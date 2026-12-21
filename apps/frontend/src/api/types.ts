/**
 * Shared frontend API domain (wire) types.
 *
 * This module is the single place API domain types live so that services never
 * import types from React components. Additional resource types are added here
 * as each migration slice lands.
 */
import { TempData } from 'temperaturechart/src/tempChart';
import type { WeightUnits } from '../components/common/interfaces/enums';
import type { CookStamp, StampTone } from './cookStamps';

export type { TempData };

/**
 * One point of a stored cook as a chart draws it.
 *
 * The chart-ready read of a cook, not the raw log: the backend thins a cook's
 * tens of thousands of readings to a chart's worth of points and answers in
 * numbers rather than the strings the device sent. Every reading is nullable
 * because a probe nobody plugged in reported nothing — a gap in the line, never
 * a temperature — and so is the moment, because a reading stored without a date
 * cannot be placed on any axis.
 */
export interface TempSample {
  date: Date | null;
  chamberTemp: number | null;
  probe1Temp: number | null;
  probe2Temp: number | null;
  probe3Temp: number | null;
}

/**
 * A smoke profile as seen by the frontend.
 *
 * The optional-on-the-wire `notes` and `woodType` fields are normalized to
 * empty strings inside the client's read path, so this domain type declares
 * them **non-optional**: callers never have to guard for `undefined`.
 */
export interface SmokeProfile {
  chamberName: string;
  probe1Name: string;
  probe2Name: string;
  probe3Name: string;
  notes: string;
  woodType: string;
}

/**
 * Pre-smoke domain type. Canonical here (the definition was relocated from the
 * component interface tree in the final cutover), so the client and every caller
 * import it from the API types module rather than reaching into a component.
 */
export interface PreSmoke {
  name?: string;
  meatType?: string;
  weight: {
    weight?: number;
    unit?: WeightUnits;
  };
  steps: string[];
  notes?: string;
}

/**
 * Post-smoke domain type. Canonical here (relocated from the React step
 * component in an earlier slice) so the service/client layer never imports a
 * domain type from a component.
 */
export interface PostSmoke {
  restTime: string;
  steps: string[];
  notes?: string;
}

/**
 * A smoke rating. Canonical here (relocated from the component interface tree in
 * the final cutover) so API call sites depend only on the API types module. The
 * persisted `_id` rides along on a fetched document and is stripped before the
 * outbound DTO is sent (see the client's ratings save projection).
 */
export interface rating {
  smokeFlavor: number;
  seasoning: number;
  tenderness: number;
  overallTaste: number;
  notes: string;
  _id?: string;
}

/**
 * The chamber Temperature Alert: whether it is on, and the range the chamber is
 * expected to hold. The alert stays silent until the chamber first reaches this
 * range, so the bounds describe the cook, not the preheat.
 */
export interface ChamberAlertSettings {
  enabled: boolean;
  low: number;
  high: number;
}

/**
 * One probe's row in the Probe Target Reached alert.
 *
 * Stored by `slot` and never by name, because a slot outlives a cook. `name` is
 * the display name the backend resolves from the active cook's smoke profile and
 * serves on the read — falling back to a generic slot label when nothing is set
 * up or the cook left that probe unnamed. It rides along on the read only; the
 * client's save projection strips it, and the backend rejects a save carrying it.
 */
export interface ProbeTargetEntry {
  slot: string;
  /** Whether this probe is being watched. */
  enabled: boolean;
  /** The temperature, °F, this probe's meat is done at. */
  target: number;
  /**
   * Where that target came from. A row marked `user` is one somebody typed a
   * temperature into, and the backend never seeds over it when a cook starts —
   * so the settings page marks the row it edits rather than leaving the backend
   * to guess from a number that looks exactly like the default.
   */
  targetSource: TargetSource;
  /**
   * How many minutes before this probe reaches its target the cook wants to be
   * warned, or `null` for not at all.
   *
   * On the probe row rather than in a list of its own, because it is about the
   * same probe reaching the same target this row already describes — the global
   * switch below only decides whether any of it is heard.
   */
  leadMinutes: number | null;
  name: string;
}

/**
 * The Falling Temperature alert: told when the chamber starts a sustained
 * downward trend, before it has dropped far enough to trip the Temperature
 * Alert's low bound.
 *
 * A block of its own beside the chamber range rather than two more fields on it:
 * the two are switched on and off independently, and neither silences the other.
 */
export interface FallingTemperatureAlertSettings {
  enabled: boolean;
  /** How many °F the chamber must have fallen. */
  dropDegrees: number;
  /** The span that fall is measured over, in minutes. */
  overMinutes: number;
}

/** Where a probe's target came from: shipped, seeded from a preset, or typed. */
export type TargetSource = 'default' | 'preset' | 'user';

/**
 * The default target temperature, °F, per meat category — what the backend puts
 * on the watched probes when a cook whose meat matches that category starts.
 */
export interface TargetPresets {
  beef: number;
  pork: number;
  poultry: number;
  /**
   * The temperature, °F, the Serve Plan expects the meat to be wrapped around —
   * the milestone it keeps showing until a wrap is stamped.
   *
   * One global number rather than one per category, and stored in this block
   * because the Default target temps card is where it is edited: the settings
   * document is saved block by block, so a field written by one card and stored
   * in another's block would have the two undoing each other.
   */
  wrapTemp: number;
}

/** The Probe Target Reached alert: switched on as a whole, plus a row per probe. */
export interface ProbeTargetAlertSettings {
  enabled: boolean;
  probes: ProbeTargetEntry[];
}

/**
 * The Smoke Complete alert: told once, when every probe being watched has
 * reached its target.
 *
 * Only a switch, because the cook it describes is the probe watch list above —
 * a second description of "done" here could only disagree with that one. It is
 * deliberately not tied to the finish action: the person pressing Finish
 * already knows they pressed it.
 */
export interface SmokeCompleteAlertSettings {
  enabled: boolean;
}

/**
 * The heads-up alert: told before the meat is done, in time to do something
 * about it.
 *
 * Only a switch, because how long before is per probe and lives on the rows
 * above — a second copy of it here could only disagree with the row the user is
 * looking at.
 */
export interface HeadsUpAlertSettings {
  enabled: boolean;
}

/**
 * The notification settings document. Canonical here so API call sites depend
 * only on the API types module.
 *
 * It carries only what the user configures — the armed flags and fired markers
 * the server keeps while evaluating alerts live in a document of their own, and
 * never ride along on a save from the settings page. A document read back from
 * the backend also carries a persisted `_id`/`__v`, which the client's save
 * projection strips.
 */
export interface NotificationSettings {
  chamber: ChamberAlertSettings;
  fallingTemperature: FallingTemperatureAlertSettings;
  probeTarget: ProbeTargetAlertSettings;
  smokeComplete: SmokeCompleteAlertSettings;
  headsUp: HeadsUpAlertSettings;
  /**
   * The Default target temps card's block. It rides on the same read as the
   * alerts because it is the same document, but it is saved on its own — see
   * the notifications resource's `saveTargetPresets`.
   */
  targetPresets: TargetPresets;
}

/** The colour schemes the application can render in. */
export type ColorScheme = 'light' | 'dark';

/** What an operator can ask for: a fixed scheme, or "follow the device". */
export type AppearanceMode = ColorScheme | 'system';

/**
 * The installation-wide appearance preference as it goes over the wire: the
 * mode that was chosen, and what that choice resolved to on the client that
 * last wrote it.
 *
 * The resolved half is stored because a client with no colour preference of its
 * own cannot resolve "follow the device" — the touchscreen's browser reports
 * light whatever the garage looks like, so it reads this value instead of
 * asking. Declared here, alongside the other wire types, so the client and its
 * callers never import a domain type from the theme package through the API
 * layer; it is structurally the preference the shared appearance resolver reads
 * and writes.
 */
export interface AppearancePreference {
  mode: AppearanceMode;
  resolvedMode: ColorScheme;
}

/**
 * When a cook nobody ended is taken to be over: its readings have stopped for
 * this many hours.
 *
 * A block rather than a bare number because the settings document is saved
 * block by block by several independent cards — a card that had to carry a
 * loose field would be carrying the whole document, and would undo whatever the
 * card beside it had just saved.
 */
export interface AutoStopSettings {
  idleHours: number;
}

/**
 * The Serve Plan: the during-cook planner that works backwards from the time
 * the food is meant to hit the table, its off-schedule push, and the tolerance
 * that decides what counts as off.
 *
 * `driftAlert` is nested under `enabled` in meaning as well as in the UI: with
 * the planner off there is no verdict to be off, so the alert cannot fire
 * whatever it says.
 */
export interface ServePlanSettings {
  enabled: boolean;
  driftAlert: boolean;
  /** Minutes of slack, either side of the pull-by time, that count as off plan. */
  driftMin: number;
}

/**
 * The application settings document: everything the installation configures,
 * whether or not it has anything to do with notifications.
 */
export interface ApplicationSettings {
  chamber: ChamberAlertSettings;
  fallingTemperature: FallingTemperatureAlertSettings;
  probeTarget: ProbeTargetAlertSettings;
  smokeComplete: SmokeCompleteAlertSettings;
  headsUp: HeadsUpAlertSettings;
  targetPresets: TargetPresets;
  appearance: AppearancePreference;
  autoStop: AutoStopSettings;
  cookLog: CookLogSettings;
  servePlan: ServePlanSettings;
}

/** The cook log's own settings: the stamps a cook may be logged with. */
export interface CookLogSettings {
  stamps: CookStamp[];
}

/**
 * The central smoke-session state singleton as seen by the frontend: which
 * smoke is current and whether it is actively smoking. Canonical here so
 * services and the client never import domain types from React land.
 */
export interface State {
  smokeId: string;
  smoking: boolean;
}

/**
 * The smoke aggregate root: a smoke owns its child documents by id
 * (pre-smoke, temperature series, post-smoke, profile, rating) plus its date
 * and lifecycle status. Mirrors the backend `Smoke` schema. Child ids are the
 * seam through which the delete cascade and review reads resolve the pieces.
 */
export interface Smoke {
  _id?: string;
  /**
   * The five child ids, each optional because a cook holds one only once that
   * child exists: a cook finished without Post-Smoke filled in, or never
   * scored, carries no id for those pieces. Declaring them required said the
   * opposite, and the review read believed it — asking the backend for
   * `postSmoke/undefined` and logging the 400 it answered with.
   */
  preSmokeId?: string;
  tempsId?: string;
  postSmokeId?: string;
  smokeProfileId?: string;
  ratingId?: string;
  date: Date;
  status: number;
  /**
   * The Serve Plan as the cook stored it: when the food is meant to hit the
   * table, and how long the meat rests before it is carved.
   *
   * The rest is the cook's one canonical rest — the planner's stepper and the
   * Post-Smoke "Rest Time" field are two views of this single value, so the
   * plan and the record can never disagree.
   *
   * Optional because a cook nobody planned — and every cook recorded before the
   * plan existed — has neither. `null` is how a plan is cleared.
   */
  serveAt?: Date | null;
  restMinutes?: number | null;
  /**
   * The pull: when the meat came off the smoker, and what the watched probe
   * read as it did. Stamped by the server on the Smoke → Post-Smoke advance,
   * never written from here — it is what happened, not what was asked for.
   *
   * Absent until the meat comes off; the temperature stays absent for a cook
   * pulled with no probe being watched, since nothing was measuring the meat.
   */
  pullAt?: Date | null;
  pullTemp?: number | null;
}

/**
 * A write of the Serve Plan: either half on its own.
 *
 * Either half, because that is how the plan is edited: a tap on the card's
 * "Serving at" stepper moves dinner and says nothing about the rest, and the
 * Post-Smoke rest field says nothing about dinner. A payload carrying both
 * every time would have the two overwriting each other whenever another device
 * had just moved the other one.
 */
export interface ServePlanWrite {
  serveAt?: Date | null;
  restMinutes?: number | null;
}

/** How the cook is running against the plan, as the backend judges it. */
export type ServeVerdict = 'early' | 'ontrack' | 'behind' | 'unknown';

/**
 * One thing the plan is still waiting on: the wrap while it is still ahead, the
 * pull, and the end of the rest.
 *
 * `at` is a `Date` here rather than the ISO string the wire carries — converted
 * in the client's read path, for the same reason the estimate's `eta` is.
 */
export interface ServePlanMilestone {
  kind: 'wrap' | 'pullBy' | 'restUntil';
  /** When it happens; `null` for the wrap, which is a temperature not a time. */
  at: Date | null;
  /** The temperature it happens at, °F; only the wrap hint carries one. */
  temp: number | null;
}

/**
 * The Serve Plan of the cook in progress, worked out server-side.
 *
 * The verdict is the backend's and is never re-derived here: the phone, the
 * touchscreen and the push notification must not be able to disagree about
 * whether dinner is on time.
 */
export interface ServePlanStatus {
  /** When the food is meant to hit the table, as the cook stored it. */
  serveAt: Date;
  /** How long the meat rests, in minutes, as the cook stored it. */
  restMinutes: number;
  /** Serve time less the rest: the last moment the meat can come off. */
  pullBy: Date;
  /**
   * Minutes of cushion between the projection and the pull-by time — negative
   * when the cook is running late, and `null` while no trustworthy projection
   * exists, which is the only thing that makes the verdict `unknown`.
   */
  slackMinutes: number | null;
  verdict: ServeVerdict;
  milestones: ServePlanMilestone[];
}

/**
 * A cook's timing and extremes, as the backend derives them: when it started
 * and finished, how long it ran, how hot it ever got, and what it was being
 * taken to.
 *
 * Every field is nullable because a cook recorded before the stamps existed —
 * or one that kept no readings at all — genuinely has no such number, and the
 * screens render that absence as an em-dash. The two stamps are `Date`s here
 * rather than the ISO strings the wire carries: the client's read path converts
 * them, so nothing downstream subtracts one string from another.
 */
export interface SmokeTimeline {
  startedAt: Date | null;
  finishedAt: Date | null;
  durationMs: number | null;
  peakChamber: number | null;
  peakMeat: number | null;
  targetTemp: number | null;
}

/**
 * How the cook in progress is going, as the backend judges it: warming up, on
 * track, stalled, off the heat, or done — and `null` when no probe is being
 * watched, so there is nothing to be going towards at all.
 */
export type CompletionState = 'warming' | 'ok' | 'stalled' | 'paused' | 'done';

/**
 * When the cook in progress will be done, derived server-side on every read.
 *
 * Nullable throughout, and for two different reasons the card tells apart by the
 * state: a `warming` cook has no numbers *yet*, while a `null` state means no
 * probe is being watched and there is nothing to estimate towards.
 *
 * `eta` is a `Date` here rather than the ISO string the wire carries, converted
 * in the client's read path for the same reason the timeline's stamps are: the
 * card formats it as a clock time, and formatting a string is a card reading
 * "Invalid Date" to whoever is planning dinner around it.
 */
export interface CompletionEstimate {
  state: CompletionState | null;
  /** When the meat is expected to reach its target. */
  eta: Date | null;
  /** How long that is from now, in hours. */
  hoursRemaining: number | null;
  /** How fast the meat is climbing, °F/hr. */
  ratePerHour: number | null;
  /** How far it has come from where it started, as a percentage. */
  progressPercent: number | null;
  /** The first reading of the cook on the watched probe, °F. */
  startTemp: number | null;
  /** What the watched probe is set to be done at, °F. */
  targetTemp: number | null;
}

/** The cook in progress: its timeline so far, and where it is going. */
export interface CurrentSmokeTimeline extends SmokeTimeline {
  estimate: CompletionEstimate;
  /**
   * The Serve Plan, when the feature is on and this cook has one. `null` in
   * both other cases — a client reading no plan renders no card, and the
   * settings it already reads say which of the two it is.
   */
  servePlan: ServePlanStatus | null;
}

/**
 * A cook described whole, without its readings: the smoke parent plus the child
 * resources that say what was planned, what was stamped on it, how long it took
 * and how it scored. The deep client fetches the parent, then the children in
 * parallel, and fills any absent piece with a typed default so a single missing
 * child never fails the whole read. Every field is non-optional: callers render
 * it without per-piece guards.
 *
 * This is what a screen that describes a cook needs. The raw temperature log —
 * tens of thousands of readings on a long cook — is deliberately not part of
 * it; see {@link SmokeReview} for the read that carries it.
 */
export interface SmokeSummary {
  smoke: Smoke;
  /**
   * The cook's timing, derived server-side. `null` when the backend could not
   * be asked for it — the review still renders, with its timing fields blank,
   * rather than the whole screen failing over one absent piece.
   */
  timeline: SmokeTimeline | null;
  preSmoke: PreSmoke;
  smokeProfile: SmokeProfile;
  postSmoke: PostSmoke;
  rating: rating;
}

/**
 * The review read-model, raw log and all: everything {@link SmokeSummary} says
 * about a cook plus the readings themselves, for the one screen that draws them
 * from the log. A reader that only describes a cook takes the summary, so the
 * megabytes of a long cook's log are fetched where they are drawn and nowhere
 * else.
 */
export interface SmokeReview extends SmokeSummary {
  temps: TempData[];
}

/**
 * A history row: the denormalized summary the history list renders per smoke.
 * Canonical here so the client's history read stays free of component imports.
 */
export interface SmokeHistory {
  name: string;
  meatType: string;
  weight: string;
  weightUnit: string;
  woodType: string;
  date: string;
  smokeId: string;
  overAllRating: string;
  /**
   * How long the cook ran, in milliseconds, or `null` when nothing recorded
   * enough to say. The card renders the absence as an em-dash.
   */
  durationMs: number | null;
  /**
   * Everything written about the cook — its pre-smoke, smoke, post-smoke and
   * review notes — with the stages nobody wrote anything for left out.
   *
   * The list never shows them; the search reads them, because the word a user
   * remembers ("spritzed") was typed on a screen they do not remember.
   */
  notes: string[];
}

/**
 * A browser push subscription as it goes over the wire to
 * `notifications/subscribe` — the JSON form of the browser's `PushSubscription`
 * (`subscription.toJSON()`), which is exactly what the backend stores.
 */
export interface PushSubscriptionPayload {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/**
 * One personal record: the cook that holds it, and the number it holds it with.
 *
 * The value is raw — milliseconds, pounds, °F, a 0–10 score — because how a
 * record reads is the screen's business, not the wire's.
 */
export interface StatRecord {
  smokeId: string;
  /** The cook's name, or — for an unnamed cook — its meat and its day. */
  label: string;
  /** ISO, or `null` for a cook with no date recorded. */
  date: string | null;
  value: number;
}

/** How much of one meat has been cooked, and how often. */
export interface MeatStat {
  meatType: string;
  sessions: number;
  pounds: number;
}

/** How often one wood has been burned. */
export interface WoodStat {
  woodType: string;
  sessions: number;
}

/**
 * Everything the Stats screen shows, derived server-side.
 *
 * Every aggregate is nullable, and all of them are `null` for an archive with
 * nothing completed in it: a user who has never finished a cook has not cooked
 * for zero hours, they have no average at all. `totalSessions` is the one
 * figure that is always a number, and it is what tells the screen whether it is
 * looking at statistics or at an empty archive.
 */
export interface Stats {
  totalSessions: number;
  /** Time on the smoker across every cook whose length is known, ms. */
  totalCookMs: number | null;
  totalPounds: number | null;
  approximateServings: number | null;
  /** Mean overall-taste score across the cooks that were rated, 0–10. */
  averageRating: number | null;
  averageCookMs: number | null;
  totalRestMs: number | null;
  woodTypeCount: number;
  meatTypeCount: number;
  records: {
    highestRated: StatRecord | null;
    longestCook: StatRecord | null;
    heaviestCut: StatRecord | null;
    /** `null` until finished cooks carry a stamped chamber peak. */
    hottestChamber: StatRecord | null;
  };
  /** Per-meat totals, most-cooked first. */
  byMeat: MeatStat[];
  /** Per-wood totals, most-burned first. */
  byWood: WoodStat[];
  categoryAverages: {
    smokeFlavor: number | null;
    seasoning: number | null;
    tenderness: number | null;
    overallTaste: number | null;
  };
}

/**
 * One tap of the cook log: what was done, when, and what the pit was at.
 *
 * The moment is the server's, so a phone and a touchscreen cannot disagree
 * about the order things happened in; the four temperatures are the snapshot
 * the backend took from the newest reading, and any of them may be `null` when
 * the probe reported nothing (a cook stamped before its first reading, an
 * unplugged probe).
 *
 * `label` and `tone` are the snapshot taken when the stamp was tapped. A
 * client renders the catalogue's current label for a key it still knows and
 * falls back to these, which is what keeps a removed custom stamp legible.
 */
export interface CookEvent {
  _id: string;
  smokeId: string;
  stampKey: string;
  label: string;
  tone: StampTone;
  /** Converted from the wire's ISO string in the client's read path. */
  at: Date;
  chamberTemp: number | null;
  probe1Temp: number | null;
  probe2Temp: number | null;
  probe3Temp: number | null;
}
