/**
 * Deep API client.
 *
 * Owns everything above the transport port: URL construction, response
 * shaping, and (in later slices) normalization, error mapping, create-vs-update
 * routing, aggregates and the ordered delete cascade. It throws typed errors —
 * it never resolves `undefined`.
 */
import { ApiError, TransportPort, createHttpTransport } from 'api-transport/src';
import { UNREPORTED } from 'temperaturechart/src/chartGeometry';
import { WireCookEvent, cookEventsFromWire } from './cookEventFrames';
import { CookStamp, normalizeStamps } from './cookStamps';
import { PushNotConfiguredError } from './errors';
import { SmokeEventPort, noopEventPort } from './events';
import { createSocketEventPort } from './socketEventAdapter';
import {
  AppearancePreference,
  ApplicationSettings,
  AutoStopSettings,
  ChamberAlertSettings,
  CompletionEstimate,
  CookEvent,
  CurrentSmokeTimeline,
  FallingTemperatureAlertSettings,
  NotificationSettings,
  ProbeTargetAlertSettings,
  ProbeTargetEntry,
  PostSmoke,
  PreSmoke,
  PushSubscriptionPayload,
  ServePlanMilestone,
  ServePlanSettings,
  ServePlanStatus,
  ServePlanWrite,
  Smoke,
  SmokeHistory,
  SmokeProfile,
  SmokeReview,
  SmokeSummary,
  SmokeTimeline,
  State,
  Stats,
  TargetPresets,
  TempData,
  TempSample,
  rating,
} from './types';

/**
 * The notification settings a smoker starts from — the same defaults the
 * backend serves for a deployment that has never saved any. Held here so the
 * settings page and the save projection agree about what "unset" means.
 */
export const defaultNotificationSettings = (): NotificationSettings => ({
  chamber: { enabled: false, low: 225, high: 275 },
  fallingTemperature: DEFAULT_FALLING_TEMPERATURE,
  probeTarget: {
    enabled: false,
    probes: PROBE_SLOTS.map((slot, index) => ({
      slot,
      enabled: false,
      target: DEFAULT_PROBE_TARGET,
      targetSource: 'default',
      leadMinutes: null,
      name: `Probe ${index + 1}`,
    })),
  },
  smokeComplete: { enabled: false },
  headsUp: { enabled: false },
  targetPresets: DEFAULT_TARGET_PRESETS,
});

/** The smoker's meat probe slots, in the order the settings page lists them. */
const PROBE_SLOTS = ['probe1', 'probe2', 'probe3'];

/** The target a probe carries until the user sets one — where a brisket is done. */
const DEFAULT_PROBE_TARGET = 203;

/**
 * The Falling Temperature alert a deployment that has configured nothing has:
 * off, at the 10°F over 10 minutes the backend ships. A document stored before
 * the block existed reads back as this, so the card renders a sensitivity
 * rather than two empty boxes.
 */
const DEFAULT_FALLING_TEMPERATURE: FallingTemperatureAlertSettings = {
  enabled: false,
  dropDegrees: 10,
  overMinutes: 10,
};

/**
 * The temperature each category of meat is taken to be done at until the user
 * says otherwise, mirroring the backend's own defaults so a deployment that has
 * never saved any renders the same three numbers the backend would seed from.
 */
const DEFAULT_TARGET_PRESETS: TargetPresets = {
  beef: 203,
  pork: 195,
  poultry: 165,
  wrapTemp: 165,
};

/**
 * The settings document as it goes over the wire on a save: the same shape
 * without the resolved probe names, which the backend serves but will not accept.
 */
type NotificationSettingsPayload = Omit<NotificationSettings, 'probeTarget' | 'targetPresets'> & {
  probeTarget: Omit<ProbeTargetAlertSettings, 'probes'> & {
    probes: Omit<ProbeTargetEntry, 'name'>[];
  };
};

export interface TempsResource {
  /** GET `temps` — the current smoke's temperature series. */
  getCurrent(): Promise<TempData[]>;
  /** GET `temps/:id` — a stored temperature series by id. */
  getById(id: string): Promise<TempData[]>;
  /**
   * GET `temps/:id/series?points=N` — a stored cook thinned to a chart's worth
   * of points. `points` is what the caller wants rather than what it gets: the
   * backend serves the nearest size it draws, so a caller never has to know the
   * range.
   */
  getSeries(id: string, points?: number): Promise<TempSample[]>;
  /** DELETE `temps/:id` — remove a stored temperature series. */
  deleteById(id: string): Promise<void>;
}

export interface SmokeProfileResource {
  /** GET `smokeProfile/current` — the current smoke's profile (normalized). */
  getCurrent(): Promise<SmokeProfile>;
  /** GET `smokeProfile/:id` — a stored profile by id (normalized). */
  getById(id: string): Promise<SmokeProfile>;
  /** POST `smokeProfile/current` — save the current profile (DTO-projected). */
  saveCurrent(profile: SmokeProfile): Promise<SmokeProfile>;
  /** DELETE `smokeProfile/:id` — remove a stored profile. */
  deleteById(id: string): Promise<void>;
}

export interface PreSmokeResource {
  /** GET `presmoke/` — the current smoke's pre-smoke document. */
  getCurrent(): Promise<PreSmoke>;
  /** GET `presmoke/:id` — a stored pre-smoke document by id. */
  getById(id: string): Promise<PreSmoke>;
  /** POST `presmoke` — save the current pre-smoke (projected to the DTO whitelist). */
  saveCurrent(preSmoke: PreSmoke): Promise<PreSmoke>;
  /** DELETE `presmoke/:id` — remove a stored pre-smoke document. */
  deleteById(id: string): Promise<void>;
}

export interface PostSmokeResource {
  /** GET `postSmoke/current` — the current smoke's post-smoke document. */
  getCurrent(): Promise<PostSmoke>;
  /** GET `postSmoke/:id` — a stored post-smoke document by id. */
  getById(id: string): Promise<PostSmoke>;
  /** POST `postSmoke/current` — save the current post-smoke (projected to the DTO whitelist). */
  saveCurrent(postSmoke: PostSmoke): Promise<PostSmoke>;
  /** DELETE `postSmoke/:id` — remove a stored post-smoke document. */
  deleteById(id: string): Promise<void>;
}

export interface RatingsResource {
  /** GET `ratings` — the current smoke's rating. */
  getCurrent(): Promise<rating>;
  /** GET `ratings/:id` — a stored rating by id. */
  getById(id: string): Promise<rating>;
  /**
   * Persist a rating. Routes create vs update from the presence of `_id`:
   * a rating with an id updates the id-scoped path, one without creates on the
   * collection path. The outbound body is projected to the backend DTO
   * whitelist on both paths (see {@link toRatingsPayload}).
   */
  save(rating: rating): Promise<rating>;
  /** DELETE `ratings/:id` — remove a stored rating. */
  deleteById(id: string): Promise<void>;
}

export interface NotificationsResource {
  /**
   * GET `appSettings` — the alert settings, or `undefined` when the backend has
   * none yet (callers keep their defaults). The settings document is
   * application-scoped: this reads the block of it the settings page edits.
   */
  getSettings(): Promise<NotificationSettings | undefined>;
  /**
   * POST `appSettings` — projects the document to the backend DTO whitelist,
   * filling any missing field with its default and stripping the persisted
   * `_id`/`__v` a fetched-then-saved document carries. Both matter: the backend
   * validates strictly, so either a stray field or a half-filled block is a 400
   * the save-on-unmount could only swallow. Only the alert block is sent, so
   * saving alerts never disturbs the appearance.
   */
  saveSettings(input: unknown): Promise<NotificationSettings>;
  /**
   * POST `appSettings` — store the default target temps, and nothing else.
   *
   * Its own operation rather than part of {@link saveSettings} because the
   * Default target temps card and the alerts card are two writers of one
   * document, both on screen together: a save that carried the whole document
   * would undo whichever edit the other card had just made.
   */
  saveTargetPresets(presets: TargetPresets): Promise<TargetPresets>;
  /**
   * GET `notifications/publicKey` — the VAPID application server key, read from
   * the backend at subscribe time rather than baked into this bundle. Rejects
   * with a {@link PushNotConfiguredError} when the deployment has no key
   * configured, so the caller can surface "push is not set up on the server"
   * distinctly from a transient failure instead of handing `undefined` to
   * `PushManager.subscribe`.
   */
  getPublicKey(): Promise<string>;
  /**
   * POST `notifications/subscribe` — register (or re-register) this browser's
   * push subscription. The backend upserts on the endpoint, so calling this
   * with an already-known endpoint succeeds and refreshes the stored keys.
   */
  registerSubscription(subscription: PushSubscriptionPayload): Promise<void>;
  /**
   * POST `notifications/test` — dispatch a test push to every subscription and
   * resolve how many browsers it actually reached. The backend answers 200 even
   * when the push service rejected every send (it only logs those), so `sent`
   * is the only signal that separates "it arrived" from "it reached nobody" —
   * callers must branch on it rather than treating the call itself as success.
   */
  sendTest(): Promise<{ sent: number }>;
}

/**
 * What an installation nobody has chosen an appearance on is taken to have
 * chosen: follow the device, recorded as the touchscreen's own default.
 *
 * The API layer's copy of the value the appearance resolver and the backend both
 * start from — kept here rather than imported so the wire types stay free of
 * domain imports, and pinned to the shared one by the client's tests. The
 * recorded half costs this browser nothing either way: it resolves "follow the
 * device" against the machine it is running on and never reads that half. The
 * touchscreen does, which is why it says dark.
 */
export const DEFAULT_APPEARANCE_PREFERENCE: AppearancePreference = {
  mode: 'system',
  resolvedMode: 'dark',
};

export interface AppearanceResource {
  /**
   * GET `appSettings` — the installation's stored appearance preference.
   *
   * Always a preference: an installation nobody has chosen an appearance on
   * holds {@link DEFAULT_APPEARANCE_PREFERENCE}, so a caller has a scheme to
   * render rather than an absence to interpret. A read that cannot be made
   * rejects, which is a different thing entirely.
   */
  get(): Promise<AppearancePreference>;
  /**
   * POST `appSettings` — store the preference. Sends the appearance block
   * alone, so a browser repainting itself never writes back alert settings the
   * operator may be editing elsewhere.
   */
  save(preference: AppearancePreference): Promise<AppearancePreference>;
}

/**
 * The idle threshold a deployment nobody has tuned auto-stops on: six hours.
 *
 * The API layer's copy of the backend's own default, so an installation whose
 * settings document predates the field — and one that has never saved any —
 * shows the number the backend is actually deciding by rather than a blank
 * field.
 */
export const DEFAULT_AUTO_STOP_SETTINGS: AutoStopSettings = { idleHours: 6 };

export interface AutoStopResource {
  /**
   * GET `appSettings` — how many idle hours mean a cook that nobody ended is
   * over.
   *
   * Always a threshold: a document written before the field existed reads as
   * the shipped six hours, which is what the backend decides by, rather than as
   * an absence every caller would have to have its own opinion about.
   */
  get(): Promise<AutoStopSettings>;
  /**
   * POST `appSettings` — store the threshold, sending its block alone so the
   * cards beside it on the settings screen keep whatever they last saved.
   */
  save(settings: AutoStopSettings): Promise<AutoStopSettings>;
}

/**
 * The Serve Plan a deployment nobody has changed it on carries: the planner on,
 * its off-schedule push on, half an hour of tolerance.
 *
 * The API layer's copy of the backend's own defaults — on rather than off,
 * unlike the alert blocks, because the planner is part of the cook screen and
 * the switch exists to remove it. A card that guessed "off" here would blank
 * the feature for a moment on every load.
 */
export const DEFAULT_SERVE_PLAN_SETTINGS: ServePlanSettings = {
  enabled: true,
  driftAlert: true,
  driftMin: 30,
};

/** The tolerance range and step the During-the-cook stepper offers, in minutes. */
export const MIN_DRIFT_MINUTES = 15;
export const MAX_DRIFT_MINUTES = 180;
export const DRIFT_MINUTES_STEP = 15;

export interface ServePlanResource {
  /**
   * GET `appSettings` — the installation's Serve Plan.
   *
   * Always a plan: a document written before the block existed reads as the
   * shipped one, which is what the backend serves, rather than as an absence
   * every caller would have to have its own opinion about.
   */
  get(): Promise<ServePlanSettings>;
  /**
   * POST `appSettings` — store the plan, sending its block alone so the cards
   * beside it on the settings screen keep whatever they last saved.
   */
  save(settings: ServePlanSettings): Promise<ServePlanSettings>;
}

export interface StateResource {
  /** GET `state` — the current smoke-session state. */
  get(): Promise<State>;
  /** PUT `state/toggleSmoking` — flip active-smoking; rejects on failure. */
  toggleSmoking(): Promise<State>;
  /**
   * PUT `state/clearSmoke` — reset the session. Also fires the injected event
   * port's clear signal so connected devices reset; the client never touches
   * the socket library itself.
   */
  clearSmoke(): Promise<State>;
}

export interface SmokeResource {
  /** GET `smoke/:id` — a stored smoke aggregate by id. */
  getById(id: string): Promise<Smoke>;
  /** GET `smoke/all` — every stored smoke. */
  getAll(): Promise<Smoke[]>;
  /** POST `smoke/finish` — finalize the current smoke. */
  finish(): Promise<Smoke>;
  /**
   * Delete a smoke and its five child records: one DELETE `smoke/:id`, which
   * the backend answers by removing the children before the smoke itself.
   *
   * This is the only way to delete a smoke, and it is named for what it does:
   * the route is deep, so there is no shallow parent-only delete to offer (a
   * `deleteById` beside it, shallow as it is on every other resource, would
   * read as one and take the whole cook with it).
   *
   * The ordering that makes the operation retryable — children first, parent
   * last, so a failure never orphans anything — is the server's now; it used to
   * be six requests issued from here, which made every network hiccup between
   * them a way to end up half-deleted. A failure rejects with the typed
   * {@link ApiError} and the same call can simply be made again.
   */
  deleteCascade(id: string): Promise<void>;
  /**
   * GET the composed review read-model for a smoke: one call that fetches the
   * parent, then its five child resources in parallel, filling any absent piece
   * with a typed default (see {@link SmokeReview}). A missing parent rejects
   * with the typed {@link ApiError}; a missing single child does not fail the
   * whole read.
   *
   * This read carries the cook's whole raw temperature log, which on a long
   * cook is megabytes. Only a caller that draws from the log itself should ask
   * for it; a caller that merely describes a cook takes {@link getSummary}.
   */
  getReview(id: string): Promise<SmokeReview>;
  /**
   * GET the same composition without the raw temperature log: the cook's
   * record, plan, profile, post-smoke, rating and timing.
   *
   * Not an option on {@link getReview} but a read of its own, because the log
   * is the expensive part: a screen that never draws a reading — compare, above
   * all, which draws its chart from the decimated series endpoint instead —
   * cannot silently pay for it, since the value it gets back does not have it.
   */
  getSummary(id: string): Promise<SmokeSummary>;
  /**
   * GET `smoke/current` — the cook in progress, or `null` when no session is
   * set up.
   *
   * The read the Post-Smoke step is drawn from: the pull it was stamped with,
   * and the rest duration it shares with the planner. Nothing is set up is not
   * an error but the ordinary state of an app nobody is cooking with, so it is
   * answered as no cook rather than raised.
   */
  getCurrent(): Promise<Smoke | null>;
  /**
   * POST `smoke/current/pull` — record that the meat has come off.
   *
   * The moment and the temperature are the backend's own: it stamps its clock
   * and what the watched probe last read, so two devices advancing the same
   * cook cannot disagree about when the rest began. Safe to repeat — the pull
   * is stamped once and every later call answers the cook unchanged — which is
   * what lets the step advance make it without knowing whether it already has.
   */
  stampPull(): Promise<Smoke | null>;
  /**
   * PUT `smoke/current/serve-plan` — set the plan of the cook in progress:
   * when the food is meant to hit the table, how long the meat rests, or
   * either on its own.
   *
   * Either half alone, because that is how the plan is edited: a tap on the
   * planner card's "Serving at" moves dinner and says nothing about the rest,
   * and the Post-Smoke rest field writes a rest and says nothing about dinner.
   * A payload carrying both every time would have the two overwriting each
   * other whenever another device had just moved the other one.
   *
   * On the current cook rather than an id: a plan is only ever about the
   * session that is running. Answered with the cook as it now stands — or
   * `null` when no cook is set up, which is not an error but the same nothing
   * as having no cook to plan.
   */
  saveServePlan(plan: ServePlanWrite): Promise<Smoke | null>;
}

export interface TimelineResource {
  /** GET `timeline/:id` — a stored cook's timing, stamps read back as dates. */
  getById(id: string): Promise<SmokeTimeline>;
  /**
   * GET `timeline/current` — the cook set up right now: its timing so far, and
   * when it is expected to be done.
   *
   * One read of the route that owns the running cook, rather than the session
   * state followed by a by-id read of whatever it pointed at: the estimate is
   * derived from three collections the client cannot compose, and a client that
   * resolved the cook itself would be a second opinion about which cook is
   * current. A deployment too old to serve the route rejects the read — as an
   * unknown id, or as nothing found — and that is answered with `null` rather
   * than an error, so a client ahead of its backend degrades to "no estimate"
   * instead of failing the screen.
   */
  getCurrent(): Promise<CurrentSmokeTimeline | null>;
}

export interface HistoryResource {
  /** GET `history` — the denormalized history rows. */
  list(): Promise<SmokeHistory[]>;
}

export interface StatsResource {
  /**
   * GET `stats` — the lifetime statistics of the archive, already derived.
   *
   * Nothing is computed on this side: every normalization rule (pounds,
   * free-text rest, folded spellings, which cook holds a record) lives in one
   * place on the backend, so the screen and any other reader cannot drift.
   */
  get(): Promise<Stats>;
}

export interface CookStampsResource {
  /**
   * GET `appSettings` — the stamps the cook log offers, in catalogue order.
   *
   * Always a catalogue: an installation that has stored none reads the six
   * defaults, so a caller has buttons to draw rather than an absence every
   * screen would have to have its own opinion about.
   */
  get(): Promise<CookStamp[]>;
  /**
   * POST `appSettings` — store the whole list.
   *
   * The whole list rather than one edited stamp, because order is part of what
   * is stored and a per-stamp write could not express a move. Only the cook-log
   * block is sent, so editing stamps never writes back alert settings somebody
   * is changing on another screen.
   */
  save(stamps: CookStamp[]): Promise<CookStamp[]>;
}

export interface CookEventsResource {
  /**
   * POST `cook-events` — log one tap against the cook in progress.
   *
   * For a tap the stamp key is the whole request: the moment and the four
   * temperatures are the backend's to decide, from its own clock and the newest
   * stored reading. A stamp logged after it was done — one spoken to Voice
   * Fill — says when with `at`, and the backend stores that moment and the
   * reading for it, if the moment is recent enough for it to believe.
   *
   * Rejects with the typed {@link ApiError} — 409 when no cook is set up, 400
   * for a stamp the backend does not know or a moment it will not date a stamp
   * to — so a client can tell "not logged" from "nothing is cooking".
   */
  record(stampKey: string, at?: Date): Promise<CookEvent>;
  /** GET `cook-events/current` — the in-progress cook's log, oldest first. */
  listCurrent(): Promise<CookEvent[]>;
  /** GET `cook-events/smoke/:smokeId` — a stored cook's log, oldest first. */
  listForSmoke(smokeId: string): Promise<CookEvent[]>;
  /** DELETE `cook-events/:id` — remove one mis-tapped event. */
  deleteById(id: string): Promise<void>;
}

export interface ApiClient {
  temps: TempsResource;
  smokeProfile: SmokeProfileResource;
  preSmoke: PreSmokeResource;
  postSmoke: PostSmokeResource;
  ratings: RatingsResource;
  notifications: NotificationsResource;
  appearance: AppearanceResource;
  autoStop: AutoStopResource;
  servePlan: ServePlanResource;
  state: StateResource;
  smoke: SmokeResource;
  timeline: TimelineResource;
  cookEvents: CookEventsResource;
  cookStamps: CookStampsResource;
  history: HistoryResource;
  stats: StatsResource;
}

/**
 * Centralized read-path normalization: the optional-on-the-wire `notes` and
 * `woodType` fields default to empty strings, applied identically to both the
 * current and by-id reads. This is the single implementation that replaces the
 * duplicated blocks that used to live in the legacy service.
 */
const normalizeProfile = (raw: SmokeProfile): SmokeProfile => ({
  ...raw,
  notes: raw.notes || '',
  woodType: raw.woodType || '',
});

/**
 * One temperature, as a number, whatever the wire made of it.
 *
 * The temps collection stores every reading as a string, so `GET temps` answers
 * with `"225"` where {@link TempData} promises 225 — a lie the type cannot see
 * and nothing downstream corrects. The chart's geometry asks whether a reading
 * is a finite number before it plots it, and `"225"` is not one, so a stored
 * cook read back raw draws as four empty lines over an axis of nothing.
 *
 * A value that is no number at all is read as the zero the hardware sends for a
 * probe that is not plugged in, which the chart draws as a gap. Passing it on
 * would be worse than dropping it: an unparseable reading plotted anyway is a
 * temperature the smoker never reached.
 */
const asReading = (value: number | string | null | undefined): number => {
  const reading = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(reading) ? reading : UNREPORTED;
};

/**
 * Centralized read-path normalization for a stored series: every reading as the
 * number its type claims it is, in the order the cook was cooked.
 *
 * This is the one place a stored cook enters the app — the live smoke screen's
 * baseline, and the History review card's whole chart, are both read through
 * here — so it is the one place the coercion belongs. Doing it further in would
 * mean each screen minding a wire format it should never have to know, and
 * doing it in the chart would mean the geometry quietly accepting samples that
 * are not what its own type says they are.
 *
 * The order is part of that shape. A series is a cook, and the screens that read
 * one read it as a sequence — a chart spans the plot with it, a hook appends
 * live readings to the end of it — but the wire carries rows, in whatever order
 * the collection was asked for them. Ordering here means no screen has to know
 * which order that was.
 */
const normalizeTemps = (raw: TempData[]): TempData[] =>
  raw
    .map(temp => ({
      ...temp,
      ChamberTemp: asReading(temp.ChamberTemp),
      MeatTemp: asReading(temp.MeatTemp),
      Meat2Temp: asReading(temp.Meat2Temp),
      Meat3Temp: asReading(temp.Meat3Temp),
    }))
    .sort((one, other) => new Date(one.date).getTime() - new Date(other.date).getTime());

/**
 * A chart-ready point as JSON carries it: the moment is a string, since JSON
 * has no date type.
 */
type WireTempSample = Omit<TempSample, 'date'> & { date: string | Date | null };

/**
 * Read-path normalization for a thinned cook: the moment of each point becomes
 * a `Date`.
 *
 * The readings themselves arrive as the numbers (and the nulls) the series
 * endpoint already made of them, so this is the only crossing left — and it is
 * the one that matters to a chart, which subtracts one moment from another to
 * place a point along an elapsed axis.
 */
const normalizeSeries = (raw: WireTempSample[]): TempSample[] =>
  (raw ?? []).map(sample => ({
    date: asMoment(sample.date),
    chamberTemp: sample.chamberTemp ?? null,
    probe1Temp: sample.probe1Temp ?? null,
    probe2Temp: sample.probe2Temp ?? null,
    probe3Temp: sample.probe3Temp ?? null,
  }));

/**
 * A timeline as JSON carries it: the two stamps are strings, since JSON has no
 * date type and Nest serializes a `Date` as ISO.
 */
type WireTimeline = Omit<SmokeTimeline, 'startedAt' | 'finishedAt'> & {
  startedAt: string | Date | null;
  finishedAt: string | Date | null;
};

/** A stamp off the wire as the moment it names, or `null` when there is none. */
const asMoment = (value: string | Date | null | undefined): Date | null => {
  if (!value) {
    return null;
  }
  const moment = value instanceof Date ? value : new Date(value);
  return Number.isNaN(moment.getTime()) ? null : moment;
};

/**
 * Read-path normalization for a cook: the moments stored on it become `Date`s,
 * and a session with no cook set up stays nothing.
 *
 * The same conversion the timeline's stamps get, and for the same reason: the
 * rest countdown subtracts the pull from the current time, and
 * `Date.now() - '2026-08-30T17:00:00.000Z'` is `NaN` — a countdown of nothing
 * on a card that would otherwise say the rest is over.
 */
const normalizeSmoke = (raw: Smoke | null | undefined): Smoke | null =>
  raw
    ? {
        ...raw,
        date: asMoment(raw.date) ?? raw.date,
        serveAt: asMoment(raw.serveAt),
        pullAt: asMoment(raw.pullAt),
      }
    : null;

/**
 * Read-path normalization for a cook's timing: the stamps become `Date`s.
 *
 * The one place it can be done. The elapsed clock subtracts the start from the
 * current time, and `Date.now() - '2026-08-01T10:00:00.000Z'` is `NaN` — which
 * renders as a clock reading `NaN:NaN:NaN` rather than as an error anybody
 * would notice in review.
 */
const normalizeTimeline = (raw: WireTimeline): SmokeTimeline => ({
  startedAt: asMoment(raw?.startedAt),
  finishedAt: asMoment(raw?.finishedAt),
  durationMs: raw?.durationMs ?? null,
  peakChamber: raw?.peakChamber ?? null,
  peakMeat: raw?.peakMeat ?? null,
  targetTemp: raw?.targetTemp ?? null,
});

/**
 * The running cook as JSON carries it: the timeline's two stamps and the
 * estimate's `eta` are strings, since JSON has no date type.
 */
type WireCurrentTimeline = WireTimeline & {
  estimate?: (Omit<CompletionEstimate, 'eta'> & { eta: string | Date | null }) | null;
  servePlan?: WireServePlan | null;
};

/** A Serve Plan as JSON carries it: every moment in it is a string. */
type WireServePlan = Omit<ServePlanStatus, 'serveAt' | 'pullBy' | 'milestones'> & {
  serveAt: string | Date;
  pullBy: string | Date;
  milestones?: (Omit<ServePlanMilestone, 'at'> & { at: string | Date | null })[];
};

/**
 * Read-path normalization for the Serve Plan: every moment in it becomes a
 * `Date`, and a backend that answers no block at all — the feature switched
 * off, or a cook nobody planned — reads as no plan.
 *
 * A plan without the serve time it is worked back from is not a plan: nothing
 * downstream could place the pull or the rest, so it is answered as none rather
 * than as a card built around `Invalid Date`.
 */
const normalizeServePlan = (raw: WireServePlan | null | undefined): ServePlanStatus | null => {
  const serveAt = asMoment(raw?.serveAt);
  const pullBy = asMoment(raw?.pullBy);
  if (!raw || !serveAt || !pullBy) {
    return null;
  }
  return {
    serveAt,
    pullBy,
    restMinutes: raw.restMinutes ?? 0,
    slackMinutes: raw.slackMinutes ?? null,
    verdict: raw.verdict ?? 'unknown',
    milestones: (raw.milestones ?? []).map(milestone => ({
      kind: milestone.kind,
      at: asMoment(milestone.at),
      temp: milestone.temp ?? null,
    })),
  };
};

/**
 * Read-path normalization for the running cook: the stamps and the estimated
 * completion moment all become `Date`s, and an absent estimate block — which is
 * what a deployment older than the estimator answers with — reads as an estimate
 * of nothing rather than as `undefined` every caller would have to guard.
 */
const normalizeCurrentTimeline = (raw: WireCurrentTimeline): CurrentSmokeTimeline => ({
  ...normalizeTimeline(raw),
  estimate: {
    state: raw?.estimate?.state ?? null,
    eta: asMoment(raw?.estimate?.eta),
    hoursRemaining: raw?.estimate?.hoursRemaining ?? null,
    ratePerHour: raw?.estimate?.ratePerHour ?? null,
    progressPercent: raw?.estimate?.progressPercent ?? null,
    startTemp: raw?.estimate?.startTemp ?? null,
    targetTemp: raw?.estimate?.targetTemp ?? null,
  },
  servePlan: normalizeServePlan(raw?.servePlan),
});

/**
 * Outbound projection to the exact backend DTO whitelist (chamber name, three
 * probe names, notes, wood type). Stray persisted fields such as `_id`/`__v`
 * that ride along on a fetched-then-saved profile are stripped, preserving the
 * strict-validation-edge behavior introduced by PR #323.
 */
const toProfileDto = (profile: SmokeProfile): SmokeProfile => ({
  chamberName: profile.chamberName,
  probe1Name: profile.probe1Name,
  probe2Name: profile.probe2Name,
  probe3Name: profile.probe3Name,
  notes: profile.notes,
  woodType: profile.woodType,
});

// Coerce a weight value to a number for the backend `@IsNumber()` DTO. The UI
// text input stores the weight as a string at runtime, so a raw forward would
// 400 on the strict edge. Empty/undefined/non-numeric weights become
// `undefined` (not `NaN`, which would still fail validation) so the shape stays
// unambiguous.
const toNumericWeight = (value: unknown): number | undefined => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const numeric = Number(value);
  return Number.isNaN(numeric) ? undefined : numeric;
};

// Project a pre-smoke down to exactly the fields the backend PreSmokeDto
// whitelists. A fetched current pre-smoke document carries persisted `_id`/`__v`
// (and a `weight._id` on the nested subdocument) that the strict validation edge
// (forbidNonWhitelisted) would reject on save.
const toPreSmokePayload = (preSmoke: PreSmoke) => ({
  name: preSmoke.name,
  meatType: preSmoke.meatType,
  weight: {
    unit: preSmoke.weight?.unit,
    weight: toNumericWeight(preSmoke.weight?.weight),
  },
  steps: preSmoke.steps,
  notes: preSmoke.notes,
});

// Project a post-smoke down to exactly the fields the backend PostSmokeDto
// whitelists, so a fetched document's persisted `_id`/`__v` cannot ride along
// and trip the strict validation edge (forbidNonWhitelisted) on save.
const toPostSmokePayload = (postSmoke: PostSmoke) => ({
  restTime: postSmoke.restTime,
  steps: postSmoke.steps,
  notes: postSmoke.notes,
});

/**
 * Project a rating down to exactly the fields the backend RatingsDto whitelists.
 * The strict validation edge (forbidNonWhitelisted, introduced by PR #323)
 * rejects a body carrying stray fields such as the persisted `_id`/`__v` that
 * ride along on a fetched rating document.
 */
const toRatingsPayload = (rating: rating): rating => ({
  smokeFlavor: rating.smokeFlavor,
  seasoning: rating.seasoning,
  tenderness: rating.tenderness,
  overallTaste: rating.overallTaste,
  notes: rating.notes,
});

/**
 * Project a notification settings document onto the backend
 * ApplicationSettingsDto whitelist: exactly the alert blocks the user owns, each
 * completed from the defaults. A document read from the backend carries a
 * persisted `_id`/`__v` that the strict validation edge (forbidNonWhitelisted,
 * PR #323) rejects on save, and a partially-filled block fails its own
 * validation — this is the one place both are handled.
 */
const toNotificationSettingsPayload = (input: unknown): NotificationSettingsPayload => {
  const document = input as Partial<NotificationSettings> | null | undefined;
  const chamber = document?.chamber as Partial<ChamberAlertSettings> | undefined;
  const defaults = defaultNotificationSettings();
  return {
    chamber: {
      enabled: chamber?.enabled ?? defaults.chamber.enabled,
      low: chamber?.low ?? defaults.chamber.low,
      high: chamber?.high ?? defaults.chamber.high,
    },
    probeTarget: {
      enabled: document?.probeTarget?.enabled ?? defaults.probeTarget.enabled,
      // Named without a spread: the resolved `name` is the backend's to serve
      // and not the user's to save, and the strict edge 400s a body carrying it.
      probes: probeEntriesWithDefaults(document?.probeTarget?.probes).map(probe => ({
        slot: probe.slot,
        enabled: probe.enabled,
        target: probe.target,
        targetSource: probe.targetSource,
        // Null rather than omitted when there is no heads-up: the backend reads
        // an absent field as "an older client that never heard of it", which
        // cannot clear a lead the row already carries.
        leadMinutes: probe.leadMinutes,
      })),
    },
    fallingTemperature: fallingWithDefaults(document?.fallingTemperature),
    smokeComplete: {
      enabled: document?.smokeComplete?.enabled ?? defaults.smokeComplete.enabled,
    },
    headsUp: {
      enabled: document?.headsUp?.enabled ?? defaults.headsUp.enabled,
    },
  };
};

/**
 * The Falling Temperature block completed from the shipped sensitivity,
 * whatever subset of it was given — mirroring the backend's own read, so a
 * document written before the block neither renders as empty fields nor saves
 * as a half block the strict edge would refuse.
 */
const fallingWithDefaults = (
  falling: Partial<FallingTemperatureAlertSettings> | null | undefined
): FallingTemperatureAlertSettings => ({
  enabled: falling?.enabled ?? DEFAULT_FALLING_TEMPERATURE.enabled,
  dropDegrees: falling?.dropDegrees ?? DEFAULT_FALLING_TEMPERATURE.dropDegrees,
  overMinutes: falling?.overMinutes ?? DEFAULT_FALLING_TEMPERATURE.overMinutes,
});

/**
 * Exactly one entry per probe slot, in slot order, whatever subset was given —
 * mirroring the backend's own read, so a half-filled document neither saves as
 * a shorter list nor renders as fewer rows.
 */
const probeEntriesWithDefaults = (
  probes: ProbeTargetEntry[] | null | undefined
): ProbeTargetEntry[] =>
  PROBE_SLOTS.map((slot, index) => {
    const entry = probes?.find(candidate => candidate?.slot === slot);
    const target = entry?.target ?? DEFAULT_PROBE_TARGET;
    return {
      slot,
      enabled: entry?.enabled ?? false,
      target,
      targetSource: entry?.targetSource ?? inheritedProvenance(target),
      leadMinutes: entry?.leadMinutes ?? null,
      name: entry?.name?.trim() || `Probe ${index + 1}`,
    };
  });

/**
 * What a target stored before provenance was recorded has to be read as,
 * mirroring the backend's own rule.
 *
 * Editable per-probe targets shipped a release before seeding did, so a stored
 * row can carry a temperature somebody typed with nothing saying they did. Any
 * temperature that is not the shipped default got there by hand and is read as
 * theirs, so a session start never seeds over it; one still on the default is
 * indistinguishable from a row nobody opened and stays seedable.
 */
const inheritedProvenance = (target: number): TargetSource =>
  target === DEFAULT_PROBE_TARGET ? 'default' : 'user';

/**
 * The three default target temps, filling in any the document is missing — a
 * deployment older than the card has none stored, and its fields still have to
 * render numbers rather than blanks.
 */
const presetsWithDefaults = (
  presets: Partial<TargetPresets> | null | undefined
): TargetPresets => ({
  beef: presets?.beef ?? DEFAULT_TARGET_PRESETS.beef,
  pork: presets?.pork ?? DEFAULT_TARGET_PRESETS.pork,
  poultry: presets?.poultry ?? DEFAULT_TARGET_PRESETS.poultry,
  // A document written before the wrap temperature existed reads as the shipped
  // 165°F, mirroring the backend: the field has to show the number the plan is
  // actually measuring against rather than a blank.
  wrapTemp: presets?.wrapTemp ?? DEFAULT_TARGET_PRESETS.wrapTemp,
});

/**
 * Per-piece typed defaults for the review aggregate. Any child resource that is
 * absent (the wire returns a 404) is filled with its default so a single
 * missing piece never fails the whole composed read. Each default is the
 * empty/neutral value for its domain type — never `undefined`.
 */
const defaultPreSmoke: PreSmoke = { weight: {}, steps: [] };
const defaultSmokeProfile: SmokeProfile = {
  chamberName: '',
  probe1Name: '',
  probe2Name: '',
  probe3Name: '',
  notes: '',
  woodType: '',
};
const defaultTemps: TempData[] = [];
const defaultPostSmoke: PostSmoke = { restTime: '', steps: [] };
const defaultRating: rating = {
  smokeFlavor: 0,
  seasoning: 0,
  tenderness: 0,
  overallTaste: 0,
  notes: '',
};

/**
 * One child of a cook, read by the id the cook carries — or its default,
 * unasked, when the cook carries no id for it.
 *
 * A cook holds an id per child only once that child exists: finish a cook
 * without filling in Post-Smoke and `postSmokeId` is simply absent. Reading
 * such a child anyway builds the path `postSmoke/undefined`, which the backend
 * rejects as a malformed id (400) — so the screen rendered its defaults while
 * the browser console filled with errors about reads that were never going to
 * answer. No id is not a failed read but nothing to read, and the two are
 * answered the same way: the child's typed default.
 */
const readChild = async <T>(
  id: string | null | undefined,
  read: (childId: string) => Promise<T>,
  fallback: T
): Promise<T> => (id ? read(id).catch(() => fallback) : fallback);

/**
 * A cook described from its record: the five children that say what was
 * planned, how it went and how it scored, read in parallel.
 *
 * Each absent piece (404) falls back to its typed default rather than failing
 * the whole aggregate. The raw temperature log is not among them — it is the
 * one child that costs megabytes, so it is read by the caller that draws it.
 */
const describeCook = async (
  transport: TransportPort,
  id: string,
  smoke: Smoke
): Promise<SmokeSummary> => {
  const [preSmoke, smokeProfile, postSmoke, rating, timeline] = await Promise.all([
    readChild(
      smoke.preSmokeId,
      preSmokeId => transport.get<PreSmoke>(`presmoke/${preSmokeId}`),
      defaultPreSmoke
    ),
    readChild(
      smoke.smokeProfileId,
      profileId => transport.get<SmokeProfile>(`smokeProfile/${profileId}`).then(normalizeProfile),
      defaultSmokeProfile
    ),
    readChild(
      smoke.postSmokeId,
      postSmokeId => transport.get<PostSmoke>(`postSmoke/${postSmokeId}`),
      defaultPostSmoke
    ),
    readChild(
      smoke.ratingId,
      ratingId => transport.get<rating>(`ratings/${ratingId}`),
      defaultRating
    ),
    // The cook's timing rides along with the children: it is derived from the
    // same series the chart draws, and the detail screen shows both. An
    // unreachable timeline blanks those fields rather than failing the screen,
    // exactly as an absent child does.
    transport
      .get<WireTimeline>(`timeline/${id}`)
      .then(normalizeTimeline)
      .catch(() => null),
  ]);
  return { smoke, timeline, preSmoke, smokeProfile, postSmoke, rating };
};

export const createApiClient = (
  transport: TransportPort,
  events: SmokeEventPort = noopEventPort
): ApiClient => ({
  temps: {
    getCurrent: async () => normalizeTemps(await transport.get<TempData[]>('temps')),
    getById: async (id: string) => normalizeTemps(await transport.get<TempData[]>(`temps/${id}`)),
    getSeries: async (id: string, points?: number) =>
      normalizeSeries(
        await transport.get<WireTempSample[]>(
          `temps/${id}/series${points === undefined ? '' : `?points=${points}`}`
        )
      ),
    deleteById: async (id: string) => {
      await transport.delete<void>(`temps/${id}`);
    },
  },
  smokeProfile: {
    getCurrent: async () =>
      normalizeProfile(await transport.get<SmokeProfile>('smokeProfile/current')),
    getById: async (id: string) =>
      normalizeProfile(await transport.get<SmokeProfile>(`smokeProfile/${id}`)),
    saveCurrent: (profile: SmokeProfile) =>
      transport.post<SmokeProfile>('smokeProfile/current', toProfileDto(profile)),
    deleteById: async (id: string) => {
      await transport.delete<void>(`smokeProfile/${id}`);
    },
  },
  preSmoke: {
    getCurrent: () => transport.get<PreSmoke>('presmoke/'),
    getById: (id: string) => transport.get<PreSmoke>(`presmoke/${id}`),
    saveCurrent: (preSmoke: PreSmoke) =>
      transport.post<PreSmoke>('presmoke', toPreSmokePayload(preSmoke)),
    deleteById: async (id: string) => {
      await transport.delete<void>(`presmoke/${id}`);
    },
  },
  postSmoke: {
    getCurrent: () => transport.get<PostSmoke>('postSmoke/current'),
    getById: (id: string) => transport.get<PostSmoke>(`postSmoke/${id}`),
    saveCurrent: (postSmoke: PostSmoke) =>
      transport.post<PostSmoke>('postSmoke/current', toPostSmokePayload(postSmoke)),
    deleteById: async (id: string) => {
      await transport.delete<void>(`postSmoke/${id}`);
    },
  },
  ratings: {
    getCurrent: () => transport.get<rating>('ratings'),
    getById: (id: string) => transport.get<rating>(`ratings/${id}`),
    save: (rating: rating) =>
      rating._id
        ? transport.post<rating>(`ratings/${rating._id}`, toRatingsPayload(rating))
        : transport.post<rating>('ratings', toRatingsPayload(rating)),
    deleteById: async (id: string) => {
      await transport.delete<void>(`ratings/${id}`);
    },
  },
  notifications: {
    getSettings: async () => {
      // An empty-body 200 (no settings document yet) is normalized to `null` by
      // the transport; map it to `undefined` so "nothing yet" leaves callers on
      // their safe defaults rather than blanking the form.
      const response = await transport.get<Partial<ApplicationSettings> | null>('appSettings');
      if (!response?.chamber) {
        return undefined;
      }
      // The route serves the whole application settings document. This resource
      // is the alert half of it, so the appearance block is left where it
      // belongs rather than carried through the settings page and posted back.
      //
      // The probe rows are normalized on the way in so every caller renders a
      // row per probe: a document stored before a slot existed reads back as a
      // full list, and a row the backend could not name reads back with its
      // generic label rather than with `undefined`.
      return {
        chamber: response.chamber,
        // Completed block by block for the reason the probe rows are: a
        // document stored before this alert existed reads back as the shipped
        // sensitivity, switched off, rather than as `undefined` fields the card
        // would render as empty boxes and then fail to save.
        fallingTemperature: fallingWithDefaults(response.fallingTemperature),
        probeTarget: {
          enabled: response.probeTarget?.enabled ?? false,
          probes: probeEntriesWithDefaults(response.probeTarget?.probes),
        },
        smokeComplete: { enabled: response.smokeComplete?.enabled ?? false },
        headsUp: { enabled: response.headsUp?.enabled ?? false },
        targetPresets: presetsWithDefaults(response.targetPresets),
      };
    },
    saveSettings: (input: unknown) =>
      transport.post<NotificationSettings>('appSettings', toNotificationSettingsPayload(input)),
    saveTargetPresets: async (presets: TargetPresets) => {
      const saved = await transport.post<{ targetPresets?: TargetPresets }>('appSettings', {
        targetPresets: {
          beef: presets.beef,
          pork: presets.pork,
          poultry: presets.poultry,
          // Sent by name like the three beside it: the wrap temperature is part
          // of this card's block, and a spread would carry back anything a read
          // put on the object that the strict edge refuses.
          wrapTemp: presets.wrapTemp,
        },
      });
      return saved?.targetPresets ?? presets;
    },
    getPublicKey: async () => {
      const response = await transport.get<{ publicKey: string | null } | null>(
        'notifications/publicKey'
      );
      if (!response?.publicKey) {
        throw new PushNotConfiguredError();
      }
      return response.publicKey;
    },
    registerSubscription: async (subscription: PushSubscriptionPayload) => {
      await transport.post<PushSubscriptionPayload>('notifications/subscribe', subscription);
    },
    sendTest: () => transport.post<{ sent: number }>('notifications/test'),
  },
  appearance: {
    get: async () => {
      // The route answers with a complete document whether or not anything has
      // ever been chosen, so the only body without an appearance block comes
      // from a deployment older than the block itself. Both mean "nothing
      // chosen here", which is the documented default rather than an absence
      // every caller would have to have its own opinion about.
      const response = await transport.get<{
        appearance?: AppearancePreference;
      } | null>('appSettings');
      return response?.appearance ?? DEFAULT_APPEARANCE_PREFERENCE;
    },
    save: async (preference: AppearancePreference) => {
      const saved = await transport.post<{ appearance?: AppearancePreference }>('appSettings', {
        appearance: { mode: preference.mode, resolvedMode: preference.resolvedMode },
      });
      return saved?.appearance ?? preference;
    },
  },
  autoStop: {
    get: async () => {
      // The route answers with a complete document, so the only body without an
      // auto-stop block comes from a deployment older than the block itself —
      // which the backend still auto-stops on the shipped threshold.
      const response = await transport.get<{
        autoStop?: AutoStopSettings;
      } | null>('appSettings');
      return response?.autoStop ?? DEFAULT_AUTO_STOP_SETTINGS;
    },
    save: async (settings: AutoStopSettings) => {
      const saved = await transport.post<{ autoStop?: AutoStopSettings }>('appSettings', {
        autoStop: { idleHours: settings.idleHours },
      });
      return saved?.autoStop ?? settings;
    },
  },
  servePlan: {
    get: async () => {
      // The route answers with a complete document, so the only body without a
      // serve-plan block comes from a deployment older than the block — which
      // the backend reads as the shipped plan.
      const response = await transport.get<{
        servePlan?: ServePlanSettings;
      } | null>('appSettings');
      return response?.servePlan ?? DEFAULT_SERVE_PLAN_SETTINGS;
    },
    save: async (settings: ServePlanSettings) => {
      const saved = await transport.post<{ servePlan?: ServePlanSettings }>('appSettings', {
        // Named rather than spread: the strict validation edge 400s a body
        // carrying anything the DTO does not declare, and this save happens on
        // the way out of the screen where a refusal is an edit silently lost.
        servePlan: {
          enabled: settings.enabled,
          driftAlert: settings.driftAlert,
          driftMin: settings.driftMin,
        },
      });
      return saved?.servePlan ?? settings;
    },
  },
  state: {
    get: () => transport.get<State>('state'),
    toggleSmoking: () => transport.put<State>('state/toggleSmoking'),
    clearSmoke: () => {
      events.emitClear();
      return transport.put<State>('state/clearSmoke');
    },
  },
  smoke: {
    // Normalized as the current cook is: read by id it comes over the same
    // JSON, and a serve time left as the string it arrived as is a `Date` only
    // to the compiler — the first `getTime()` asked of it throws.
    getById: async (id: string): Promise<Smoke> => {
      const raw = await transport.get<Smoke>(`smoke/${id}`);
      return normalizeSmoke(raw) ?? raw;
    },
    getAll: () => transport.get<Smoke[]>('smoke/all'),
    finish: () => transport.post<Smoke>('smoke/finish'),
    deleteCascade: async (id: string) => {
      // One request: the backend's delete route removes the cook's five
      // children before the cook itself. Ordering the cascade from here meant
      // six round trips any of which could be the last one to arrive.
      await transport.delete<void>(`smoke/${id}`);
    },
    getReview: async (id: string): Promise<SmokeReview> => {
      // Fetch the parent first: a missing parent throws the typed ApiError.
      const smoke = await transport.get<Smoke>(`smoke/${id}`);
      // The log is read alongside the other children rather than after them, so
      // asking for it costs no extra round trip's worth of waiting.
      const [described, temps] = await Promise.all([
        describeCook(transport, id, smoke),
        readChild(
          smoke.tempsId,
          tempsId => transport.get<TempData[]>(`temps/${tempsId}`).then(normalizeTemps),
          defaultTemps
        ),
      ]);
      return { ...described, temps };
    },
    getSummary: async (id: string): Promise<SmokeSummary> => {
      const smoke = await transport.get<Smoke>(`smoke/${id}`);
      return describeCook(transport, id, smoke);
    },
    getCurrent: async (): Promise<Smoke | null> =>
      normalizeSmoke(await transport.get<Smoke | null>('smoke/current')),
    stampPull: async (): Promise<Smoke | null> =>
      normalizeSmoke(await transport.post<Smoke | null>('smoke/current/pull')),
    saveServePlan: async (plan: ServePlanWrite): Promise<Smoke | null> => {
      // Named rather than spread, and only the halves the caller actually set:
      // the backend leaves an omitted half alone, while `null` clears it, and
      // the two must not be confused by a body that carried `undefined`.
      const body: ServePlanWrite = {
        ...(plan.serveAt === undefined ? {} : { serveAt: plan.serveAt }),
        ...(plan.restMinutes === undefined ? {} : { restMinutes: plan.restMinutes }),
      };
      return normalizeSmoke(await transport.put<Smoke | null>('smoke/current/serve-plan', body));
    },
  },
  timeline: {
    getById: (id: string) => transport.get<WireTimeline>(`timeline/${id}`).then(normalizeTimeline),
    getCurrent: async (): Promise<CurrentSmokeTimeline | null> => {
      const raw = await transport
        .get<WireCurrentTimeline | null>('timeline/current')
        .catch((error: unknown) => {
          // A deployment older than the estimator has no such route: "current"
          // falls into its by-id route and is rejected as a malformed id (400),
          // or simply is not found (404). Either way the answer is that this
          // backend cannot say what the running cook is — which is the same
          // nothing a client with no session gets, and is the degradation the
          // screens already render as an em-dash. Every other failure, an
          // outage above all, still throws: the cook clock says so out loud.
          if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
            return null;
          }
          throw error;
        });
      return raw ? normalizeCurrentTimeline(raw) : null;
    },
  },
  cookStamps: {
    get: async () => {
      const response = await transport.get<{ cookLog?: { stamps?: CookStamp[] } } | null>(
        'appSettings'
      );
      return normalizeStamps(response?.cookLog?.stamps);
    },
    save: async (stamps: CookStamp[]) => {
      const saved = await transport.post<{ cookLog?: { stamps?: CookStamp[] } }>('appSettings', {
        // Named field by field, like every other block this client posts: the
        // backend validates strictly, and a stamp carrying a stray field (a
        // `_id` a fetched document brought with it) is a 400 the settings
        // page's autosave could only swallow.
        cookLog: {
          stamps: stamps.map(({ key, label, tone, enabled, custom }) => ({
            key,
            label,
            tone,
            enabled,
            custom,
          })),
        },
      });
      return normalizeStamps(saved?.cookLog?.stamps ?? stamps);
    },
  },
  cookEvents: {
    record: (stampKey: string, at?: Date) =>
      transport
        .post<WireCookEvent>('cook-events', { stampKey, ...(at && { at: at.toISOString() }) })
        .then(event => cookEventsFromWire([event])[0]),
    listCurrent: () =>
      transport.get<WireCookEvent[]>('cook-events/current').then(cookEventsFromWire),
    listForSmoke: (smokeId: string) =>
      transport.get<WireCookEvent[]>(`cook-events/smoke/${smokeId}`).then(cookEventsFromWire),
    deleteById: async (id: string) => {
      await transport.delete<void>(`cook-events/${id}`);
    },
  },
  history: {
    list: () => transport.get<SmokeHistory[]>('history'),
  },
  stats: {
    get: () => transport.get<Stats>('stats'),
  },
});

/** The cloud API base URL baked into the bundle, read once at construction. */
const cloudBaseUrl = (): string | undefined => process.env.REACT_APP_CLOUD_URL;

/**
 * Builds the production client: the HTTP (axios) transport bound to the cloud
 * API base URL, plus the socket-backed event port so `clearSmoke` broadcasts
 * over the websocket. This is the single wiring site that pairs the
 * transport-pure client with its one side-effect adapter, and the only place
 * that decides where the transport points.
 */
export const createProductionApiClient = (): ApiClient =>
  createApiClient(
    // "No current resource" is `null` throughout this app — hooks and components
    // branch on it — so the empty body a NestJS `null` return produces is mapped
    // here rather than leaking `''` into component state.
    createHttpTransport(cloudBaseUrl(), { emptyBodyAsNull: true }),
    createSocketEventPort()
  );

let defaultClient: ApiClient | undefined;

/**
 * The lazily-constructed production client shared by non-React call sites (the
 * legacy service shims) and used as the React context default. Constructed once
 * on first use so importing this module never touches axios or the environment.
 */
export const getDefaultApiClient = (): ApiClient => {
  if (!defaultClient) {
    defaultClient = createProductionApiClient();
  }
  return defaultClient;
};
