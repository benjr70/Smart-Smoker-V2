/**
 * Typed backend fixture for the e2e suite: seeding + data hygiene.
 *
 * Every entity it seeds is named with the `smoke-test-` prefix (see
 * `test-entity.ts`). Two teardown modes:
 *   - `cleanup()` deletes exactly the entities this run created (tracked by id),
 *     for use in a spec's `afterEach`/`finally`;
 *   - `sweep()` deletes only `smoke-test-*` leftovers from prior crashed runs,
 *     for use once at suite start.
 *
 * Both end by healing a *dangling current smoke* — the state a crashed run
 * leaves pointing at a pre-smoke it deleted, which 404s every later
 * `POST /api/presmoke`. Both seeds that make that call — `createPreSmoke()` and
 * `seedCompletedSmoke()` — heal it inline as well, so a run that walks into the
 * poison recovers instead of failing at fixture setup.
 *
 * All backend I/O goes through an injected `HttpTransport`, which keeps the
 * seed/cleanup/sweep logic unit-testable without a live stack.
 */
import type { HttpTransport } from './http-transport.ts';
import { FetchTransport } from './http-transport.ts';
import { resolveUrls } from '../config/urls.ts';
import {
  TEST_ENTITY_PREFIX,
  isTestEntityName,
  selectTestEntities,
  testEntityName,
} from './test-entity.ts';

const PRESMOKE_PATH = '/api/presmoke';
const PRESMOKE_ALL_PATH = '/api/presmoke/all';
const SMOKE_PATH = '/api/smoke';
const STATE_PATH = '/api/state';
const TEMPS_PATH = '/api/temps';
const APP_SETTINGS_PATH = '/api/appSettings';

/**
 * The cook a seeded completed smoke is given: a chamber coming up to
 * temperature with one probe in the meat, which is what a smoke that somebody
 * actually ran looks like. Short enough to post in a fixture, long enough that
 * the review card has a line to draw rather than a dot.
 */
const SEEDED_COOK: readonly CookReading[] = [
  { chamber: 180, meat: 80 },
  { chamber: 215, meat: 110 },
  { chamber: 232, meat: 145 },
  { chamber: 228, meat: 168 },
  { chamber: 240, meat: 203 },
];

/** How far apart the seeded readings are taken, so the cook spans real time. */
const SEEDED_READING_GAP_MS = 15 * 60 * 1000;

/**
 * The one failure a pre-smoke save is allowed to heal and retry: the 404 the
 * backend answers with while the *current* smoke references a pre-smoke
 * document that no longer exists (`PreSmoke <id> not found`). Any other 404 is
 * somebody else's bug and must reach the report intact.
 */
const STALE_PRESMOKE_REFERENCE = /\(404\)[\s\S]*PreSmoke\s+\S+\s+not found/i;

/**
 * A transport failure the backend itself answered with `404 Not Found` — the
 * only failure that proves a document is gone rather than merely unreadable.
 * `FetchTransport` puts the status in the message it throws; a 5xx, a proxy
 * timeout or a dropped connection carries no status at all, and none of them
 * may be read as proof of anything.
 */
const NOT_FOUND_RESPONSE = /\bfailed \(404\)/;

/** A record the fixture created, retained so `cleanup()` can delete it exactly. */
export interface SeededEntity {
  /** Logical resource type: `presmoke` (delete-by-id) or `smoke` (cascade). */
  resource: 'presmoke' | 'smoke';
  /** Backend document id. */
  id: string;
  /** The prefixed name the entity was created with. */
  name: string;
}

export interface CreatePreSmokeOptions {
  /** Human hint folded into the generated (still prefixed) name. */
  label?: string;
  meatType?: string;
  weightLb?: number;
}

export interface SeedRatings {
  smokeFlavor?: number;
  seasoning?: number;
  tenderness?: number;
  overallTaste?: number;
}

export interface SeedCompletedSmokeOptions extends CreatePreSmokeOptions {
  woodType?: string;
  restTime?: string;
  ratings?: SeedRatings;
  /**
   * The prep steps the cook was planned with. Defaulted to the empty row the
   * wizard starts on, so a seed that says nothing about method looks exactly
   * like the untouched form it always did.
   */
  steps?: string[];
  /** The wrap-up steps, same. */
  postSmokeSteps?: string[];
  /**
   * Stamps to tap onto the cook log, by catalogue key (`wood`, `wrap`, …), in
   * the order they happened. A seeded cook is unstamped unless asked for.
   */
  stamps?: string[];
  /**
   * The readings the cook is recorded with, oldest first, minutes apart.
   * Defaulted to {@link SEEDED_COOK} — a chamber climbing to temperature,
   * which is what a cook somebody ran looks like.
   *
   * Asked for by a spec that cares *which* reading is the extreme one: a
   * climbing cook's hottest reading is its last, so it cannot tell a peak that
   * counts the first reading from one that drops it.
   */
  cook?: readonly CookReading[];
}

/** One reading of a seeded cook: the chamber, and the one probe in the meat. */
export interface CookReading {
  chamber: number;
  meat: number;
}

/** The ids `adoptCurrentSmoke()` resolved for the smoke the UI created. */
export interface AdoptedSmoke {
  /** The in-progress smoke the pre-smoke save opened. */
  smokeId: string;
  /** The pre-smoke document the wizard wrote. */
  preSmokeId: string;
  /** The (prefixed) name the wizard was driven with. */
  name: string;
}

/** The resolved values a completed smoke was seeded with, for assertions. */
export interface SeededSmoke {
  smokeId: string;
  name: string;
  meatType: string;
  weightLb: number;
  weightUnit: string;
  woodType: string;
  restTime: string;
  ratings: Required<SeedRatings>;
  /** The prep steps the cook was planned with, as they were written. */
  steps: string[];
  /** The wrap-up steps, same. */
  postSmokeSteps: string[];
  /** The stamp keys tapped onto the cook log, in the order they happened. */
  stamps: string[];
}

interface NamedDoc {
  _id: string;
  name?: string | null;
}

/** The chamber Temperature Alert block of the global settings document. */
export interface ChamberAlertRange {
  enabled: boolean;
  low: number;
  high: number;
}

/**
 * The Falling Temperature alert as it is stored: the switch, how far the chamber
 * must have fallen, and the span that fall is measured over.
 */
export interface FallingTemperatureSensitivity {
  enabled: boolean;
  dropDegrees: number;
  overMinutes: number;
}

/** One probe's row in the Probe Target Reached alert, as it is stored. */
interface ProbeTargetEntryDoc {
  slot: string;
  enabled: boolean;
  target: number;
  /** Where the target came from: shipped, seeded from a preset, or the cook's own. */
  targetSource?: string;
  /** Resolved from the active cook and served on the read only; never saved. */
  name?: string;
}

/** Shape of `GET /api/appSettings` — only the blocks this fixture reads. */
interface ApplicationSettingsDoc {
  chamber?: Partial<ChamberAlertRange> | null;
  fallingTemperature?: Partial<FallingTemperatureSensitivity> | null;
  probeTarget?: {
    enabled?: boolean;
    probes?: ProbeTargetEntryDoc[];
  } | null;
}

/** A probe slot of the Probe Target Reached watch list. */
export type ProbeSlot = 'probe1' | 'probe2' | 'probe3';

/** One probe's target as it is stored: the number, the watch, and whose it is. */
export interface StoredProbeTarget {
  target: number;
  enabled: boolean;
  targetSource?: string;
}

/** The Serve Plan stored on a cook; `null` is a half nobody has set. */
export interface StoredServePlan {
  serveAt: Date | null;
  restMinutes: number | null;
}

/**
 * Shape of `GET /api/smoke/:id` — the sub-entity ids a cascade delete needs,
 * and the Serve Plan the cook carries.
 */
interface SmokeDoc {
  _id: string;
  serveAt?: string | null;
  restMinutes?: number | null;
  preSmokeId?: string;
  smokeProfileId?: string;
  tempsId?: string;
  postSmokeId?: string;
  ratingId?: string;
}

export class BackendFixture {
  private readonly http: HttpTransport;
  private readonly created: SeededEntity[] = [];
  /** Deferred restore actions (e.g. global config the run mutated in place). */
  private readonly teardowns: Array<() => Promise<void>> = [];

  constructor(http: HttpTransport = new FetchTransport(resolveUrls().backend)) {
    this.http = http;
  }

  /**
   * Seed a pre-smoke. The backend creates the associated smoke and current
   * state as a side effect (the same `POST /api/presmoke` the frontend uses).
   */
  async createPreSmoke(options: CreatePreSmokeOptions = {}): Promise<SeededEntity> {
    const name = testEntityName(options.label ?? 'presmoke');
    const body = {
      name,
      meatType: options.meatType ?? 'Brisket',
      weight: { unit: 'Lb', weight: options.weightLb ?? 10 },
      steps: [''],
      notes: '',
    };
    const doc = await this.savePreSmoke(body);
    const entity: SeededEntity = { resource: 'presmoke', id: doc._id, name };
    this.created.push(entity);
    return entity;
  }

  /**
   * Save the pre-smoke, healing a poisoned current smoke if that is what the
   * save failed on. A crashed run can leave the state pointing at a smoke whose
   * pre-smoke was deleted, and from then on every `POST /api/presmoke` 404s on
   * the stale reference — including this run's own retries. So a failed save
   * heals *once* and retries *once*.
   */
  private async savePreSmoke(body: Record<string, unknown>): Promise<NamedDoc> {
    try {
      return await this.http.post<NamedDoc>(PRESMOKE_PATH, body);
    } catch (error) {
      if (!STALE_PRESMOKE_REFERENCE.test(error instanceof Error ? error.message : String(error))) {
        throw error;
      }
      const healed = await this.clearDanglingCurrentSmoke().catch(() => false);
      if (!healed) {
        throw error;
      }
      try {
        return await this.http.post<NamedDoc>(PRESMOKE_PATH, body);
      } catch {
        // The heal was a hypothesis and it was wrong: report the failure the
        // run actually started with rather than the retry's echo of it, and
        // stop here — one heal, one retry, never a loop.
        throw error;
      }
    }
  }

  /**
   * Adopt the smoke a *journey* just created through the wizard UI.
   *
   * A UI-created pre-smoke has no id the fixture could record at creation time,
   * so without this the run's records would only be reclaimable by the prefix
   * `sweep()` — which runs at suite start, not at the end of the spec that made
   * the mess. Adopt closes that gap: it resolves the current smoke and its
   * pre-smoke through the same API the frontend uses, and registers the smoke
   * for the exact-delete cascade in `cleanup()`. The prefix sweep stays as the
   * crash safety net for runs that die before their teardown.
   *
   * Three failures, none of which tracks the smoke for deletion, and each of
   * which reads as itself rather than as one of the others:
   *   - no current smoke exists (the UI save never landed) — a clear error
   *     rather than a silently empty cleanup;
   *   - the current pre-smoke's name is not `smoke-test-*` — the fixture must
   *     never be able to delete a real cook, so an unprefixed record is never
   *     adopted (this is the same guarantee `sweep()` gets from the prefix);
   *   - a lookup could not be read at all — see `resolveForAdopt`. Deletion
   *     still needs the prefix proof it never got, but the state clear is
   *     registered anyway so the unverified smoke does not stay *current* and
   *     poison every spec that follows.
   *
   * The adopted smoke is still the *current* one, so cleanup also clears the
   * state: deleting a current smoke without clearing it leaves a stale
   * `preSmokeId` that 404s every later pre-smoke save.
   */
  async adoptCurrentSmoke(
    options: { timeoutMs?: number; lookupTimeoutMs?: number } = {}
  ): Promise<AdoptedSmoke> {
    const smokeId = await this.waitForCurrentSmoke('the UI-created pre-smoke', options.timeoutMs);
    const lookupTimeoutMs = options.lookupTimeoutMs ?? 5_000;
    const smoke = await this.resolveForAdopt<SmokeDoc>(
      `${SMOKE_PATH}/${smokeId}`,
      smokeId,
      lookupTimeoutMs
    );
    const preSmokeId = smoke?.preSmokeId ?? '';
    if (!preSmokeId) {
      throw this.unverifiableAdopt(
        smokeId,
        'it links no pre-smoke, so there is no name to check the prefix against'
      );
    }
    const pre = await this.resolveForAdopt<NamedDoc>(
      `${PRESMOKE_PATH}/${preSmokeId}`,
      smokeId,
      lookupTimeoutMs
    );
    const name = pre?.name ?? '';
    if (!isTestEntityName(name)) {
      throw new Error(
        `Refusing to adopt current smoke ${smokeId}: its pre-smoke name ${JSON.stringify(name)} ` +
          `does not carry the ${TEST_ENTITY_PREFIX} prefix, so it may not be deleted by cleanup()`
      );
    }
    this.created.push({ resource: 'smoke', id: smokeId, name });
    this.registerClearSmoke();
    return { smokeId, preSmokeId, name };
  }

  /**
   * Read one of the documents adopt's safety decision depends on.
   *
   * A read that fails must never collapse into the "not a `smoke-test-` entity"
   * refusal: that message sends whoever reads the CI failure hunting a naming
   * bug when the real cause was the transport. So a failure is retried for a
   * short window first (a blip under Playwright load is ordinary), and if it
   * stays broken it surfaces as its own diagnosis, carrying the path and the
   * underlying error.
   */
  private async resolveForAdopt<T>(path: string, smokeId: string, timeoutMs: number): Promise<T> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      try {
        return await this.http.get<T>(path);
      } catch (error) {
        if (Date.now() >= deadline) {
          throw this.unverifiableAdopt(
            smokeId,
            `GET ${path} failed (${error instanceof Error ? error.message : String(error)})`
          );
        }
      }
      await new Promise(r => setTimeout(r, 250));
    }
  }

  /**
   * Fail an adopt that could not prove what it was looking at. The smoke stays
   * untracked — deleting without the prefix proof is exactly what the fixture
   * may never do — but the state clear is registered first, because leaving an
   * unverified smoke *current* makes every later spec's pre-smoke save update
   * this smoke instead of opening its own.
   */
  private unverifiableAdopt(smokeId: string, detail: string): Error {
    this.registerClearSmoke();
    return new Error(
      `Could not adopt current smoke ${smokeId}: ${detail}. Nothing was tracked for deletion; ` +
        `cleanup() will clear the current smoke and the ${TEST_ENTITY_PREFIX} sweep reclaims the rest`
    );
  }

  /** Defer the current-smoke state clear to `cleanup()`. */
  private registerClearSmoke(): void {
    this.teardowns.push(async () => {
      await this.http.put(`${STATE_PATH}/clearSmoke`);
    });
  }

  /**
   * Seed a fully-populated *completed* smoke straight through the REST API the
   * frontend uses, so the secondary-flow specs (history/review/ratings/delete)
   * have a finished smoke to open without driving the whole live pipeline.
   *
   * Mirrors the real lifecycle order: pre-smoke (creates the smoke + current
   * state) -> smoke profile -> the cook itself -> post-smoke -> ratings ->
   * finish (marks Complete, which is what history returns). It then clears the
   * current smoke so the next seed starts fresh. The finished smoke is tracked
   * as a `smoke` entity so `cleanup()` can cascade-delete it, leaving no
   * `smoke-test-*` residue.
   */
  async seedCompletedSmoke(options: SeedCompletedSmokeOptions = {}): Promise<SeededSmoke> {
    const name = testEntityName(options.label ?? 'completed-smoke');
    const resolved: SeededSmoke = {
      smokeId: '',
      name,
      meatType: options.meatType ?? 'Brisket',
      weightLb: options.weightLb ?? 10,
      weightUnit: 'Lb',
      woodType: options.woodType ?? 'Hickory',
      restTime: options.restTime ?? '00:45',
      // The empty row the wizard starts on, so a seed that says nothing about
      // method still writes what an untouched form would have written.
      steps: options.steps ?? [''],
      postSmokeSteps: options.postSmokeSteps ?? [''],
      stamps: options.stamps ?? [],
      ratings: {
        smokeFlavor: options.ratings?.smokeFlavor ?? 6,
        seasoning: options.ratings?.seasoning ?? 7,
        tenderness: options.ratings?.tenderness ?? 8,
        overallTaste: options.ratings?.overallTaste ?? 9,
      },
    };

    // Through `savePreSmoke`, not the transport directly: this is the fixture
    // setup most specs open with, so it is the path a crashed run's poison is
    // likeliest to hit — and here there is no earlier `cleanup()` to have
    // healed it.
    await this.savePreSmoke({
      name: resolved.name,
      meatType: resolved.meatType,
      weight: { unit: resolved.weightUnit, weight: resolved.weightLb },
      steps: resolved.steps,
      notes: '',
    });
    // The pre-smoke POST wires up state.smokeId asynchronously; the current-
    // smoke writes below 404 until it lands, so block on it here.
    await this.waitForCurrentSmoke('the pre-smoke seed');

    await this.http.post('/api/smokeProfile/current', {
      chamberName: 'Chamber',
      probe1Name: 'Probe 1',
      probe2Name: 'Probe 2',
      probe3Name: 'Probe 3',
      woodType: resolved.woodType,
      notes: '',
    });
    await this.seedCook(options.cook);
    await this.seedStamps(resolved.stamps);

    await this.http.post('/api/postSmoke/current', {
      restTime: resolved.restTime,
      steps: resolved.postSmokeSteps,
      notes: '',
    });
    await this.http.post('/api/ratings', { ...resolved.ratings, notes: '' });

    const finished = await this.http.post<NamedDoc>('/api/smoke/finish', {});
    resolved.smokeId = String(finished?._id ?? '');
    this.created.push({ resource: 'smoke', id: resolved.smokeId, name: resolved.name });

    // Leave no active smoke behind, so the next seed opens a fresh lifecycle.
    await this.http.put(`${STATE_PATH}/clearSmoke`);

    return resolved;
  }

  /**
   * Record a short cook on the current smoke: a chamber that climbs and one
   * meat probe that follows it, the other two never plugged in.
   *
   * A finished smoke with no readings is a smoke whose review card has nothing
   * to draw, which would make every assertion about that chart pass by drawing
   * an empty frame — the exact way a chart handed unusable readings fails. So
   * the seed cooks: the readings go one at a time down the same route the
   * device service posts them (the first is what links a temps series onto the
   * smoke; a batch posted before that has nothing to belong to), and they go as
   * strings, because that is what the backend's temps DTO accepts and what it
   * stores.
   */
  private async seedCook(readings: readonly CookReading[] = SEEDED_COOK): Promise<void> {
    const start = Date.now() - readings.length * SEEDED_READING_GAP_MS;
    for (const [reading, cook] of readings.entries()) {
      await this.http.post(TEMPS_PATH, {
        ChamberTemp: String(cook.chamber),
        MeatTemp: String(cook.meat),
        Meat2Temp: '0',
        Meat3Temp: '0',
        date: new Date(start + reading * SEEDED_READING_GAP_MS).toISOString(),
      });
    }
  }

  /**
   * Tap the given stamps onto the cook log, the way both surfaces do it: the
   * key is the whole body, because the moment is the server's clock and the
   * temperatures are read from the stored series by the backend itself.
   *
   * Posted after the cook and before the finish, and both halves of that matter.
   * The route logs against the *current* smoke, so a stamp posted after the
   * archive would be refused (409) or, worse, land on whichever cook is set up
   * next; and a stamp posted before the readings would snapshot a pit that has
   * reported nothing, which is a legal entry but not the one a seeded cook is
   * meant to have.
   */
  private async seedStamps(stampKeys: readonly string[]): Promise<void> {
    for (const stampKey of stampKeys) {
      await this.http.post('/api/cook-events', { stampKey });
    }
  }

  /**
   * Seed the chamber Temperature Alert so the Settings notifications card has a
   * range to edit. Notification settings are global singleton config, not a
   * `smoke-test-*` entity, so deployed safety comes from snapshotting the
   * settings that existed before this run and restoring them on `cleanup()`.
   * Returns the seeded range.
   */
  async seedChamberAlert(range: Partial<ChamberAlertRange> = {}): Promise<ChamberAlertRange> {
    const seeded: ChamberAlertRange = {
      enabled: range.enabled ?? true,
      low: range.low ?? 210,
      high: range.high ?? 260,
    };
    const prior = await this.http.get<ApplicationSettingsDoc>(APP_SETTINGS_PATH).catch(() => null);
    // The backend answers with a complete document (defaults when it has never
    // been saved), so the snapshot is always restorable as-is.
    const priorChamber: ChamberAlertRange = {
      enabled: prior?.chamber?.enabled ?? false,
      low: prior?.chamber?.low ?? 225,
      high: prior?.chamber?.high ?? 275,
    };
    // Only the chamber block is posted: the backend merges block by block, so a
    // deployed run leaves the operator's probe watch list and the installation's
    // appearance exactly as it found them.
    // Register the restore before mutating, so cleanup always puts it back even
    // if seeding throws partway.
    this.teardowns.push(async () => {
      await this.http.post(APP_SETTINGS_PATH, { chamber: priorChamber });
    });
    await this.http.post(APP_SETTINGS_PATH, { chamber: seeded });
    return seeded;
  }

  /**
   * Seed the Falling Temperature alert so the Settings notifications card has a
   * sensitivity to edit, snapshotting and restoring it the way the chamber
   * range above is — these are the same global singleton settings, and a
   * `@deployed` run has to put the operator's own back.
   */
  async seedFallingTemperature(
    sensitivity: Partial<FallingTemperatureSensitivity> = {}
  ): Promise<FallingTemperatureSensitivity> {
    const seeded: FallingTemperatureSensitivity = {
      enabled: sensitivity.enabled ?? true,
      dropDegrees: sensitivity.dropDegrees ?? 15,
      overMinutes: sensitivity.overMinutes ?? 20,
    };
    const prior = await this.http.get<ApplicationSettingsDoc>(APP_SETTINGS_PATH).catch(() => null);
    const priorFalling: FallingTemperatureSensitivity = {
      enabled: prior?.fallingTemperature?.enabled ?? false,
      dropDegrees: prior?.fallingTemperature?.dropDegrees ?? 10,
      overMinutes: prior?.fallingTemperature?.overMinutes ?? 10,
    };
    this.teardowns.push(async () => {
      await this.http.post(APP_SETTINGS_PATH, { fallingTemperature: priorFalling });
    });
    await this.http.post(APP_SETTINGS_PATH, { fallingTemperature: seeded });
    return seeded;
  }

  /**
   * Give the cook in progress a Serve Plan, through the same
   * `PUT /api/smoke/current/serve-plan` the Serve Plan card's steppers write.
   *
   * Nothing is registered for cleanup: the plan lives on the cook, and the cook
   * is a `smoke-test-*` entity `cleanup()` already deletes.
   */
  async seedServePlan(plan: { serveAt: Date; restMinutes: number }): Promise<void> {
    await this.http.put(`${SMOKE_PATH}/current/serve-plan`, {
      serveAt: plan.serveAt.toISOString(),
      restMinutes: plan.restMinutes,
    });
  }

  /** The Serve Plan the backend holds for the cook in progress. */
  async servePlan(): Promise<StoredServePlan> {
    const smokeId = await this.waitForCurrentSmoke('the journey');
    const smoke = await this.http.get<SmokeDoc>(`${SMOKE_PATH}/${smokeId}`);
    return {
      serveAt: smoke.serveAt ? new Date(smoke.serveAt) : null,
      restMinutes: smoke.restMinutes ?? null,
    };
  }

  /** One probe's target as the backend holds it; nothing where it holds none. */
  async probeTarget(slot: ProbeSlot): Promise<StoredProbeTarget | undefined> {
    const settings = await this.http.get<ApplicationSettingsDoc>(APP_SETTINGS_PATH);
    const entry = settings.probeTarget?.probes?.find(probe => probe.slot === slot);
    return (
      entry && { target: entry.target, enabled: entry.enabled, targetSource: entry.targetSource }
    );
  }

  /**
   * Have `cleanup()` put the probe watch list back as it is now, for a journey
   * that is about to change it through the app.
   *
   * The watch list is global settings, not a `smoke-test-*` entity, so nothing
   * else would reclaim what the journey writes. Only that block is posted back —
   * the backend merges block by block — and without the probe names, which are
   * resolved from the active cook on the read and refused on a write. A list
   * that cannot be read is not restored: there is nothing known to restore it to.
   */
  async keepProbeTargets(): Promise<void> {
    const prior = await this.http.get<ApplicationSettingsDoc>(APP_SETTINGS_PATH).catch(() => null);
    const probeTarget = prior?.probeTarget;
    if (!probeTarget?.probes) {
      return;
    }
    const probes = probeTarget.probes.map(({ name: _name, ...stored }) => stored);
    this.teardowns.push(async () => {
      await this.http.post(APP_SETTINGS_PATH, { probeTarget: { ...probeTarget, probes } });
    });
  }

  /**
   * Poll `GET /api/state` until a pre-smoke save has persisted its smokeId, and
   * answer with it. `source` names what the caller was waiting on so a timeout
   * reads as a diagnosis rather than a bare stall.
   */
  private async waitForCurrentSmoke(source: string, timeoutMs = 15_000): Promise<string> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const state = await this.http.get<{ smokeId?: string }>(STATE_PATH).catch(() => null);
      if (state?.smokeId) {
        return state.smokeId;
      }
      if (Date.now() >= deadline) {
        throw new Error(`There is no current smoke: none was set by ${source}`);
      }
      await new Promise(r => setTimeout(r, 250));
    }
  }

  /**
   * Wait until the backend has stored at least `minimum` readings of the current
   * cook, and answer with how many it holds.
   *
   * A cook is visibly live on every screen long before any of it is *stored*:
   * the smoker relays a frame twice a second, but the backend persists only
   * every eleventh one, so the first seconds of a smoke exist solely in the open
   * pages' memory. Any proof that reads the cook back from the backend — a
   * reload, above all — therefore has to wait for that write, or it races the
   * persistence and fails against an empty chart.
   *
   * Times out naming what was actually stored, so a stall reads as "the cook
   * never reached the backend" rather than as an anonymous wait.
   */
  async waitForStoredTemps(minimum = 1, timeoutMs = 30_000): Promise<number> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const temps = await this.http.get<unknown[]>(TEMPS_PATH).catch(() => null);
      const stored = Array.isArray(temps) ? temps.length : 0;
      if (stored >= minimum) {
        return stored;
      }
      if (Date.now() >= deadline) {
        throw new Error(
          `The backend stored ${stored} of the ${minimum} reading(s) the cook needed: ` +
            `no smoke is running, or nothing is relaying temperatures to it`
        );
      }
      await new Promise(r => setTimeout(r, 250));
    }
  }

  /**
   * Delete exactly the entities this run created, most-recent first, then forget
   * them. Safe to call more than once (a second call is a no-op).
   */
  async cleanup(): Promise<void> {
    const toDelete = this.created.splice(0).reverse();
    for (const entity of toDelete) {
      // Best-effort: a spec may already have deleted its own record (e.g. the
      // delete journey), so a 404 here is expected and must not fail teardown.
      try {
        if (entity.resource === 'smoke') {
          await this.deleteCompletedSmoke(entity.id);
        } else {
          await this.http.delete(`${PRESMOKE_PATH}/${entity.id}`);
        }
      } catch {
        /* already gone — nothing to reclaim */
      }
    }
    // Run deferred restores (most-recent first) after entity deletions.
    const restores = this.teardowns.splice(0).reverse();
    for (const restore of restores) {
      try {
        await restore();
      } catch {
        /* best-effort restore */
      }
    }
    // Heal on the way out as well as on the way in: the deletions above are
    // themselves what can leave the state pointing at a smoke whose pre-smoke
    // is gone, and a run that hands that on fails the *next* run at fixture
    // setup — a false negative that reads as a product bug.
    try {
      await this.clearDanglingCurrentSmoke();
    } catch {
      /* best-effort heal — the suite-start sweep is the remaining safety net */
    }
  }

  /**
   * Delete a completed smoke and every record it links, mirroring the frontend's
   * own delete flow (`deleteSmokeService`): read the smoke to discover its
   * sub-entities, delete each, then the smoke itself. This is what guarantees a
   * seeded completed smoke leaves no `smoke-test-*` residue behind.
   */
  private async deleteCompletedSmoke(smokeId: string): Promise<void> {
    if (!smokeId) {
      return;
    }
    const smoke = await this.http.get<SmokeDoc>(`${SMOKE_PATH}/${smokeId}`).catch(() => null);
    if (smoke) {
      const links: Array<[string | undefined, string]> = [
        [smoke.preSmokeId, PRESMOKE_PATH],
        [smoke.smokeProfileId, '/api/smokeProfile'],
        [smoke.tempsId, '/api/temps'],
        [smoke.postSmokeId, '/api/postSmoke'],
        [smoke.ratingId, '/api/ratings'],
      ];
      for (const [id, path] of links) {
        if (id) {
          await this.http.delete(`${path}/${id}`);
        }
      }
    }
    await this.http.delete(`${SMOKE_PATH}/${smokeId}`);
  }

  /**
   * Delete `smoke-test-*` leftovers from prior crashed runs. Lists every
   * pre-smoke, keeps only the prefixed ones (real data can never match — see
   * `selectTestEntities`), and deletes those. Intended to run once before the
   * suite so a previous crash cannot leak state into a fresh run.
   */
  async sweep(): Promise<void> {
    const all = await this.http.get<NamedDoc[]>(PRESMOKE_ALL_PATH);
    const leftovers = selectTestEntities(all, doc => doc.name);
    for (const doc of leftovers) {
      await this.http.delete(`${PRESMOKE_PATH}/${doc._id}`);
    }
    await this.clearDanglingCurrentSmoke();
    // Notification settings are deliberately not swept. The settings document
    // holds a chamber range and nothing else — no name, so nothing a sweep
    // could recognise as this suite's. A crashed settings run therefore leaves
    // a range behind rather than being cleaned up by guesswork that could just
    // as easily overwrite the operator's real configuration. Each run seeds its
    // own range and restores the previous one on cleanup.
  }

  /**
   * Heal a poisoned current smoke. When a crashed run's `smoke-test-*`
   * pre-smoke is deleted (by its own `cleanup()` or by the sweep above) while
   * it is still the *current* smoke, the state keeps an in-progress smoke whose
   * `preSmokeId` points at a deleted document — and from then on every
   * `POST /api/presmoke` 404s on the stale reference, so no journey can start.
   * Detect exactly that shape, cascade-delete the orphaned smoke, and clear the
   * state. A real in-progress smoke still has its pre-smoke document, so it is
   * never touched — and neither is one whose documents merely could not be read
   * (see `isPreSmokeGone`): every step here fails *closed*, because the cascade
   * it authorizes has no `smoke-test-` prefix to fall back on.
   *
   * Answers whether it healed anything, so a caller can tell "the poison is
   * gone, worth another go" from "this failure was something else".
   */
  async clearDanglingCurrentSmoke(): Promise<boolean> {
    const state = await this.http.get<{ smokeId?: string }>(STATE_PATH).catch(() => null);
    if (!state?.smokeId) {
      return false;
    }
    const smoke = await this.http.get<SmokeDoc>(`${SMOKE_PATH}/${state.smokeId}`).catch(() => null);
    if (!smoke?.preSmokeId) {
      return false;
    }
    if (!(await this.isPreSmokeGone(smoke.preSmokeId))) {
      return false;
    }
    try {
      await this.deleteCompletedSmoke(state.smokeId);
    } catch {
      /* best-effort — clearing the state below is what unblocks pre-smoke saves */
    }
    await this.http.put(`${STATE_PATH}/clearSmoke`);
    return true;
  }

  /**
   * Answer whether the pre-smoke a current smoke links is *provably* gone —
   * the one fact that authorizes the destructive heal above.
   *
   * Proof is only what the backend answered for itself: a `404` (its
   * `getByIdOrThrow` for a document that no longer exists), or a success that
   * carries no document. Every other failure — a 502 from the tunnel, a
   * timeout under Playwright load, a dropped connection — says nothing about
   * whether the document exists, and the deployed projects run against a shared
   * dev-cloud where somebody's real cook may be the current smoke. So anything
   * ambiguous is answered "not gone": the heal is skipped, the cook survives,
   * and the worst case is the run failing on the poison it could not confirm
   * instead of deleting records it could not account for.
   */
  private async isPreSmokeGone(preSmokeId: string): Promise<boolean> {
    try {
      const pre = await this.http.get<NamedDoc | null>(`${PRESMOKE_PATH}/${preSmokeId}`);
      return !pre?._id;
    } catch (error) {
      return NOT_FOUND_RESPONSE.test(error instanceof Error ? error.message : String(error));
    }
  }
}
