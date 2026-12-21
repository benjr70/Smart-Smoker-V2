import {
  ApplicationSettings,
  DEFAULT_AUTO_STOP_IDLE_HOURS,
  DEFAULT_DRIFT_MIN,
  DEFAULT_FALL_DEGREES,
  DEFAULT_FALL_OVER_MINUTES,
  DEFAULT_WRAP_TEMP,
  FallingTemperatureAlertSettings,
  ProbeTargetEntry,
  ServePlanSettings,
  TargetPresets,
  TargetSource,
} from './app-settings.schema';
import { PROBE_SLOTS } from './probe-names';
import { defaultStamps, normalizeStamps } from './stamp-catalogue';

/**
 * The target a probe carries until the user — or the preset matched to what is
 * cooking — sets one. 203°F is where a brisket is done, which is the cook this
 * smoker is built around.
 */
export const DEFAULT_PROBE_TARGET = 203;

/**
 * The temperature each category of meat is taken to be done at until the user
 * says otherwise: brisket and other beef pulled at 203°F, pork shoulder at
 * 195°F, poultry at the 165°F it is safe to eat at.
 */
export const DEFAULT_TARGET_PRESETS: TargetPresets = {
  beef: 203,
  pork: 195,
  poultry: 165,
  wrapTemp: DEFAULT_WRAP_TEMP,
};

/**
 * The Serve Plan an installation starts with: the planner on, its off-schedule
 * push on, and half an hour of tolerance either side of the pull-by time.
 *
 * On rather than off, unlike the alert blocks: the planner is part of the cook
 * screen and the switch exists to remove it, so a fresh installation — and one
 * upgrading into this slice — finds it there.
 */
export const DEFAULT_SERVE_PLAN: ServePlanSettings = {
  enabled: true,
  driftAlert: true,
  driftMin: DEFAULT_DRIFT_MIN,
};

/**
 * The Falling Temperature alert an installation starts with: off, at 10°F over
 * 10 minutes.
 *
 * Off like every other alert — a document written before this block existed has
 * not asked to hear about a falling chamber — but carrying the sensitivity it
 * would run at, so switching it on is one switch rather than three fields.
 */
export const DEFAULT_FALLING_TEMPERATURE: FallingTemperatureAlertSettings = {
  enabled: false,
  dropDegrees: DEFAULT_FALL_DEGREES,
  overMinutes: DEFAULT_FALL_OVER_MINUTES,
};

/**
 * How long a cook still marked as smoking may go without a reading before it is
 * taken to be over, in hours.
 *
 * Declared beside the Mongoose field it defaults and re-exported here, so the
 * schema's default and this module's fallback cannot drift apart: the auto-stop
 * decision and the legacy backfill both read the setting, and neither may carry
 * a second opinion about what "unset" means.
 */
export { DEFAULT_AUTO_STOP_IDLE_HOURS } from './app-settings.schema';

/**
 * The tolerance and the wrap temperature, re-exported for the same reason: each
 * is declared beside the Mongoose field it defaults, so the schema's default
 * and this module's fallback cannot drift apart.
 */
export {
  DEFAULT_DRIFT_MIN,
  DEFAULT_WRAP_TEMP,
  MAX_DRIFT_MIN,
  MIN_DRIFT_MIN,
} from './app-settings.schema';

/**
 * The falling-chamber sensitivity and its bounds, re-exported for the same
 * reason: each is declared beside the Mongoose field it defaults, and the
 * settings page, the DTO and this module's fallback all read the one set.
 */
export {
  DEFAULT_FALL_DEGREES,
  DEFAULT_FALL_OVER_MINUTES,
  MAX_FALL_DEGREES,
  MAX_FALL_OVER_MINUTES,
  MIN_FALL_DEGREES,
  MIN_FALL_OVER_MINUTES,
} from './app-settings.schema';

/**
 * The settings an installation starts from.
 *
 * The old freeform notification rule documents are deliberately not migrated (no
 * rule in that schema ever fired correctly), so the first read after that slice
 * deployed finds either nothing or a document of the deleted shape. Both resolve
 * to these defaults rather than to an error, which is the only reason the
 * settings page still renders on an upgraded deployment.
 */
export const DEFAULT_APPLICATION_SETTINGS: ApplicationSettings = {
  chamber: { enabled: false, low: 225, high: 275 },
  // Off, at the sensitivity it would run at: an installation upgrading into
  // this slice has not asked to be told that its chamber is on the way down.
  fallingTemperature: DEFAULT_FALLING_TEMPERATURE,
  probeTarget: {
    enabled: false,
    probes: PROBE_SLOTS.map((slot) => ({
      slot,
      enabled: false,
      target: DEFAULT_PROBE_TARGET,
      targetSource: 'default',
      leadMinutes: null,
    })),
  },
  smokeComplete: { enabled: false },
  // Off, like every other alert: an installation upgrading into this one has
  // not asked to be warned before its meat is done.
  headsUp: { enabled: false },
  targetPresets: DEFAULT_TARGET_PRESETS,
  // "Follow the device", recorded as dark. The resolved half is written by
  // browsers and read only by the touchscreen, which renders it verbatim rather
  // than resolving anything itself — and this document is served whether or not
  // a browser has ever written one, so on a fresh installation this value *is*
  // what the panel in the garage renders. Light would boot it dark and then
  // repaint it to a sheet of white in an unlit room; it costs a browser nothing,
  // because a browser resolves "follow the device" against the machine in front
  // of it and never reads this half. Pinned to the clients' own default by
  // `appearance.spec.ts`.
  appearance: { mode: 'system', resolvedMode: 'dark' },
  autoStop: { idleHours: DEFAULT_AUTO_STOP_IDLE_HOURS },
  // The six shipped stamps, so the cook log works with nothing configured —
  // and so an installation upgrading into this slice reads the same buttons it
  // already had, rather than an empty grid.
  cookLog: { stamps: defaultStamps() },
  // On, alerting, half an hour of tolerance: the planner is the cook screen's,
  // not an alert nobody asked for, so an installation upgrading into this slice
  // finds it already there.
  servePlan: DEFAULT_SERVE_PLAN,
};

/**
 * Exactly one entry per probe slot, in slot order, whatever subset was stored.
 *
 * Both the settings page and the alert engine walk this list, so neither can be
 * left to guess which slots exist — and the list is what a document saved before
 * a slot existed (or with one dropped) is read back as.
 */
const withProbeEntryPerSlot = (
  stored: ProbeTargetEntry[] | null | undefined,
): ProbeTargetEntry[] =>
  PROBE_SLOTS.map((slot) => {
    const entry = stored?.find((candidate) => candidate?.slot === slot);
    const target = entry?.target ?? DEFAULT_PROBE_TARGET;
    return {
      slot,
      enabled: entry?.enabled ?? false,
      target,
      targetSource: entry?.targetSource ?? inheritedProvenance(target),
      // A row stored before the heads-up existed, and one the cook wants no
      // warning about, mean the same thing and read the same way.
      leadMinutes: entry?.leadMinutes ?? null,
    };
  });

/**
 * What a target stored before provenance was recorded has to be read as.
 *
 * Editable per-probe targets shipped a slice before seeding did, so every
 * installation upgrading into this one carries targets a person typed with
 * nothing on the row saying so. A temperature that is not the shipped default
 * could only have got there by hand, and is read as the user's: seeding must
 * never quietly replace a 145°F pork loin with a category's 195°F. One still
 * sitting on the default is indistinguishable from a row nobody ever opened,
 * so it is read as untouched and the upgraded installation still gets presets.
 */
const inheritedProvenance = (target: number): TargetSource =>
  target === DEFAULT_PROBE_TARGET ? 'default' : 'user';

/**
 * A stored (or client-supplied) document read as complete settings: every field
 * missing from it falls back to its default. One function so the read path, the
 * write path and the alert engine can never disagree about what "unset" means.
 *
 * What "its default" means is the caller's to say. Reading a document, it is
 * what the installation ships with. Merging what a client sent, it is what the
 * installation already has stored — a field the client did not send is a field
 * it is silent about, not one it asked to reset. See `saveSettings`.
 *
 * Each field is named rather than copied wholesale, because what arrives here is
 * usually a Mongoose document: its nested blocks are subdocuments whose own
 * enumerable properties are persistence internals (`$__`, `_doc`, …), not the
 * settings. Spreading one would publish those over the API and drop the values.
 * Naming every field is also what keeps the deleted rule shape from surviving a
 * save.
 */
export const withSettingsDefaults = (
  stored: Partial<ApplicationSettings> | null | undefined,
  defaults: ApplicationSettings = DEFAULT_APPLICATION_SETTINGS,
): ApplicationSettings => {
  const chamber = stored?.chamber;
  const fallingTemperature = stored?.fallingTemperature;
  const probeTarget = stored?.probeTarget;
  const smokeComplete = stored?.smokeComplete;
  const headsUp = stored?.headsUp;
  const targetPresets = stored?.targetPresets;
  const appearance = stored?.appearance;
  const autoStop = stored?.autoStop;
  const cookLog = stored?.cookLog;
  const servePlan = stored?.servePlan;
  return {
    chamber: {
      enabled: chamber?.enabled ?? defaults.chamber.enabled,
      low: chamber?.low ?? defaults.chamber.low,
      high: chamber?.high ?? defaults.chamber.high,
    },
    fallingTemperature: {
      enabled:
        fallingTemperature?.enabled ?? defaults.fallingTemperature.enabled,
      // A document written before this block existed reads as the shipped
      // sensitivity rather than as a fall of nothing over no time, which every
      // reading would satisfy.
      dropDegrees:
        fallingTemperature?.dropDegrees ??
        defaults.fallingTemperature.dropDegrees,
      overMinutes:
        fallingTemperature?.overMinutes ??
        defaults.fallingTemperature.overMinutes,
    },
    probeTarget: {
      enabled: probeTarget?.enabled ?? defaults.probeTarget.enabled,
      probes: withProbeEntryPerSlot(
        probeTarget?.probes ?? defaults.probeTarget.probes,
      ),
    },
    smokeComplete: {
      enabled: smokeComplete?.enabled ?? defaults.smokeComplete.enabled,
    },
    headsUp: {
      enabled: headsUp?.enabled ?? defaults.headsUp.enabled,
    },
    targetPresets: {
      beef: targetPresets?.beef ?? defaults.targetPresets.beef,
      pork: targetPresets?.pork ?? defaults.targetPresets.pork,
      poultry: targetPresets?.poultry ?? defaults.targetPresets.poultry,
      // A document written before the wrap temperature existed reads as the
      // shipped 165°F. An absence here would compare as "already past the wrap"
      // and drop the milestone the plan exists to remind the cook of.
      wrapTemp: targetPresets?.wrapTemp ?? defaults.targetPresets.wrapTemp,
    },
    appearance: {
      mode: appearance?.mode ?? defaults.appearance.mode,
      resolvedMode:
        appearance?.resolvedMode ?? defaults.appearance.resolvedMode,
    },
    autoStop: {
      idleHours: autoStop?.idleHours ?? defaults.autoStop.idleHours,
    },
    // Normalized rather than defaulted field by field: what is stored is a
    // list the user edits, so "unset" is only one of the ways it can arrive
    // incomplete. See `normalizeStamps` for the rest.
    cookLog: {
      stamps: normalizeStamps(cookLog?.stamps ?? defaults.cookLog.stamps),
    },
    servePlan: {
      enabled: servePlan?.enabled ?? defaults.servePlan.enabled,
      driftAlert: servePlan?.driftAlert ?? defaults.servePlan.driftAlert,
      driftMin: servePlan?.driftMin ?? defaults.servePlan.driftMin,
    },
  };
};
