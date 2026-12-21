import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { AppearanceMode, ColorScheme } from './appearance';
import { STAMP_TONES, StampTone, defaultStamps } from './stamp-catalogue';

export type ApplicationSettingsDocument = ApplicationSettings & Document;

/**
 * The chamber Temperature Alert: a low/high range the chamber is expected to
 * hold. Introduced with the notification settings; it lives on the application
 * settings document now that the same document also carries preferences that are
 * nothing to do with notifications.
 */
@Schema({ _id: false })
export class ChamberAlertSettings {
  @ApiProperty()
  @Prop({ default: false })
  enabled: boolean;

  @ApiProperty()
  @Prop({ default: 225 })
  low: number;

  @ApiProperty()
  @Prop({ default: 275 })
  high: number;
}

export const ChamberAlertSettingsSchema =
  SchemaFactory.createForClass(ChamberAlertSettings);

/**
 * How far the chamber has to have fallen, and over what span, before the
 * Falling Temperature alert says the fire is running out of fuel — and the
 * range each may be set to.
 *
 * 10°F over 10 minutes: a pit holding its temperature does not lose ten degrees
 * in ten minutes, and one whose fuel has burned through loses them before it is
 * anywhere near the range alert's low bound. The floors keep the alert away from
 * thermocouple noise and from a span shorter than the two minutes it has to hold
 * for; the ceilings are a drop no cook would call a trend and an hour, past
 * which the pit has cooled rather than started cooling.
 */
export const DEFAULT_FALL_DEGREES = 10;
export const MIN_FALL_DEGREES = 5;
export const MAX_FALL_DEGREES = 100;
export const DEFAULT_FALL_OVER_MINUTES = 10;
export const MIN_FALL_OVER_MINUTES = 5;
export const MAX_FALL_OVER_MINUTES = 60;

/**
 * The Falling Temperature alert: told when the chamber starts a sustained
 * downward trend, before it has dropped far enough to trip the Temperature
 * Alert's low bound.
 *
 * A block of its own beside the chamber range rather than two more fields on it:
 * the two alerts are switched on and off independently, and neither silences
 * the other.
 */
@Schema({ _id: false })
export class FallingTemperatureAlertSettings {
  @ApiProperty()
  @Prop({ default: false })
  enabled: boolean;

  /**
   * How many °F the chamber must have fallen. Defaulted from the one shipped
   * sensitivity above, so a change to it reaches newly written documents rather
   * than being contradicted here.
   */
  @ApiProperty({ minimum: MIN_FALL_DEGREES, maximum: MAX_FALL_DEGREES })
  @Prop({ default: DEFAULT_FALL_DEGREES })
  dropDegrees: number;

  /** The span that fall is measured over, in minutes. */
  @ApiProperty({
    minimum: MIN_FALL_OVER_MINUTES,
    maximum: MAX_FALL_OVER_MINUTES,
  })
  @Prop({ default: DEFAULT_FALL_OVER_MINUTES })
  overMinutes: number;
}

export const FallingTemperatureAlertSettingsSchema =
  SchemaFactory.createForClass(FallingTemperatureAlertSettings);

/**
 * Where a probe's target came from: nobody (the shipped default), the preset
 * seeded when the session started, or the user typing one in.
 *
 * Recorded because seeding must never overwrite a temperature a person chose,
 * and the value alone cannot tell the two apart — a hand-typed 203 looks
 * exactly like the default 203.
 */
export type TargetSource = 'default' | 'preset' | 'user';

/**
 * One probe's entry in the Probe Target Reached alert.
 *
 * Keyed by `slot` — the smoker's physical probe — and never by name: names
 * belong to the cook and are resolved live from the active smoke profile (see
 * `probe-names.ts`), so a watch list configured last weekend survives a profile
 * that renames every probe.
 */
@Schema({ _id: false })
export class ProbeTargetEntry {
  @ApiProperty()
  @Prop()
  slot: string;

  /** Whether this probe is being watched. */
  @ApiProperty()
  @Prop({ default: false })
  enabled: boolean;

  /** The temperature, °F, this probe's meat is done at. */
  @ApiProperty()
  @Prop({ default: 203 })
  target: number;

  /**
   * Where that target came from — see {@link TargetSource}.
   *
   * Deliberately without a schema default, unlike every other field here. A
   * default is applied while hydrating a stored document too, so one here would
   * put `'default'` on the rows of an installation that saved its targets
   * before provenance was recorded — asserting the app chose temperatures the
   * user typed, and handing seeding permission to overwrite them. Absent, those
   * rows read as what they are: unknown, to be inferred from the target itself
   * (see `inheritedProvenance`). Every write names the provenance explicitly,
   * so no row this application stores is left needing that inference twice.
   */
  @ApiProperty({ enum: ['default', 'preset', 'user'] })
  @Prop({ type: String })
  targetSource: TargetSource;

  /**
   * How many minutes before this probe reaches its target the cook wants to be
   * warned; `null` (or absent) for not at all.
   *
   * On the watch list rather than in a list of its own, because it is about the
   * same probe reaching the same target the row above already describes.
   *
   * Deliberately without a schema default, like the provenance beside it: a
   * default applied while hydrating would put a number of minutes onto rows of
   * an installation that never asked for a heads-up, and switching the alert on
   * would then warn about every probe on the smoker.
   */
  @ApiProperty({ required: false, nullable: true })
  @Prop({ type: Number })
  leadMinutes?: number | null;
}

export const ProbeTargetEntrySchema =
  SchemaFactory.createForClass(ProbeTargetEntry);

/**
 * The Probe Target Reached alert: switched on or off as a whole, plus one entry
 * per probe slot.
 */
@Schema({ _id: false })
export class ProbeTargetAlertSettings {
  @ApiProperty()
  @Prop({ default: false })
  enabled: boolean;

  @ApiProperty({ type: [ProbeTargetEntry] })
  @Prop({ type: [ProbeTargetEntrySchema], default: () => [] })
  probes: ProbeTargetEntry[];
}

export const ProbeTargetAlertSettingsSchema = SchemaFactory.createForClass(
  ProbeTargetAlertSettings,
);

/**
 * The Smoke Complete alert: on or off, and nothing else.
 *
 * What counts as complete is the probe watch list above — every probe being
 * watched has reached its target — so this block deliberately carries no second
 * description of it that could disagree.
 */
@Schema({ _id: false })
export class SmokeCompleteAlertSettings {
  @ApiProperty()
  @Prop({ default: false })
  enabled: boolean;
}

export const SmokeCompleteAlertSettingsSchema = SchemaFactory.createForClass(
  SmokeCompleteAlertSettings,
);

/**
 * The heads-up alert: on or off, and nothing else.
 *
 * The one global switch for "tell me before the meat is done". How long before,
 * and for which probes, is the per-probe `leadMinutes` above — this block only
 * decides whether any of it is heard, which is what a cook reaches for when
 * they want the smoker to stop talking to them.
 */
@Schema({ _id: false })
export class HeadsUpAlertSettings {
  @ApiProperty()
  @Prop({ default: false })
  enabled: boolean;
}

export const HeadsUpAlertSettingsSchema =
  SchemaFactory.createForClass(HeadsUpAlertSettings);
/**
 * The temperature, °F, a cook is taken to wrap the meat around until they say
 * otherwise — the top of the stall a brisket is wrapped through.
 *
 * Declared beside the field it defaults and re-exported from
 * `app-settings.defaults`, like the auto-stop threshold, so Mongoose's default
 * and the defaults layer's fallback are the same number by construction: the
 * wrap milestone and the settings card both read the setting, and neither may
 * carry a second opinion about what "unset" means.
 */
export const DEFAULT_WRAP_TEMP = 165;

/**
 * The default target temperature, °F, per meat category.
 *
 * One field per category rather than a free-form map: the categories are the
 * ones the matcher knows about, and a stored key it has never heard of could
 * only ever be dead weight the settings page still had to render.
 */
@Schema({ _id: false })
export class TargetPresets {
  @ApiProperty()
  @Prop({ default: 203 })
  beef: number;

  @ApiProperty()
  @Prop({ default: 195 })
  pork: number;

  @ApiProperty()
  @Prop({ default: 165 })
  poultry: number;

  /**
   * The temperature, °F, the Serve Plan expects the meat to be wrapped around.
   *
   * One global number rather than one per category: it is the stall the cook
   * wraps through, and the wrap milestone only ever describes the probe the
   * plan is measured on. It sits in this block — not in the Serve Plan's own —
   * because the card the user edits it in is the Default target temps card,
   * and the document is saved block by block: a field written by one card and
   * stored in another card's block would have the two undoing each other.
   */
  @ApiProperty()
  @Prop({ default: DEFAULT_WRAP_TEMP })
  wrapTemp: number;
}

export const TargetPresetsSchema = SchemaFactory.createForClass(TargetPresets);

/**
 * How the installation looks: the mode an operator chose, and what that choice
 * resolved to on the client that last wrote it.
 *
 * There are no user accounts here, so this is one installation-wide value shared
 * by every browser and the touchscreen rather than a per-browser one. The
 * resolved half is stored because "follow the device" cannot be resolved by a
 * client that has no device preference of its own — the touchscreen reads this
 * value instead of asking its own browser, which always claims light.
 */
@Schema({ _id: false })
export class AppearanceSettings {
  @ApiProperty({ enum: ['light', 'dark', 'system'] })
  @Prop({ default: 'system' })
  mode: AppearanceMode;

  /**
   * Defaulted dark, like {@link DEFAULT_APPLICATION_SETTINGS}: a document
   * written before any browser resolved anything still reaches the touchscreen,
   * which renders this half verbatim, and light there is a sheet of white in an
   * unlit garage. No browser is affected, because none of them read it.
   */
  @ApiProperty({ enum: ['light', 'dark'] })
  @Prop({ default: 'dark' })
  resolvedMode: ColorScheme;
}

export const AppearanceSettingsSchema =
  SchemaFactory.createForClass(AppearanceSettings);

/**
 * How long a cook still marked as smoking may go without a reading before it is
 * taken to be over, in hours.
 *
 * Six: the abandoned cooks found in production had been silent for 17 hours at
 * the shortest, and no real cook's internal gap (a lid open, a probe re-seated,
 * a short outage) comes near it.
 *
 * It lives here, beside the field it defaults, so that Mongoose's default and
 * the defaults layer's fallback are the same number by construction — the
 * auto-stop decision and the legacy backfill both read this setting, and
 * neither may carry a second opinion about what "unset" means. Re-exported from
 * `app-settings.defaults` for callers that read defaults from there; it cannot
 * be declared there, because that module imports this one.
 */
export const DEFAULT_AUTO_STOP_IDLE_HOURS = 6;

/**
 * When a cook that nobody ended is taken to be over: the readings have stopped
 * for this many hours.
 *
 * A block of its own rather than a bare field on the document, because the
 * document is saved block by block by several independent writers — a field
 * outside a block could only be saved by a writer that carried the whole
 * document, which is what block-wise saving exists to avoid.
 */
@Schema({ _id: false })
export class AutoStopSettings {
  /**
   * Hours of silence after which a cook still marked as smoking is stopped and
   * its finish backdated to its last reading. Defaulted from the one shipped
   * threshold above, so a change to it reaches newly written documents rather
   * than being contradicted here.
   */
  @ApiProperty()
  @Prop({ default: DEFAULT_AUTO_STOP_IDLE_HOURS })
  idleHours: number;
}

export const AutoStopSettingsSchema =
  SchemaFactory.createForClass(AutoStopSettings);

/**
 * One stamp of the cook log, as the settings document stores it.
 *
 * The shape is the `stamp-catalogue` module's {@link CookStamp}, restated as a
 * Mongoose sub-schema because that module is pure and knows nothing about
 * persistence — the contract lives there, and this is only how it is written
 * down. Sub-documents rather than a free-form array so a stored entry cannot
 * arrive at a client missing the fields every button is drawn from.
 */
@Schema({ _id: false })
export class StampEntry {
  /** The stamp's stable identity. Events are keyed by it, never by label. */
  @ApiProperty()
  @Prop({ required: true })
  key: string;

  @ApiProperty()
  @Prop({ required: true })
  label: string;

  /**
   * `type: String` spelled out because the field's TypeScript type is a union
   * of the six tone names: the metadata a union emits is `Object`, which
   * Mongoose refuses to infer a schema type from.
   */
  @ApiProperty({ enum: STAMP_TONES })
  @Prop({ type: String, required: true })
  tone: StampTone;

  /** A disabled stamp is not offered, and keeps every event ever logged on it. */
  @ApiProperty()
  @Prop({ default: true })
  enabled: boolean;

  /** Whether the user added it: a default may be disabled but never removed. */
  @ApiProperty()
  @Prop({ default: false })
  custom: boolean;
}

export const StampEntrySchema = SchemaFactory.createForClass(StampEntry);

/**
 * The cook log's own settings: the stamps a cook may be logged with.
 *
 * A block rather than a bare array on the document, like every other block
 * here, because the document has several independent writers and only a whole
 * block can be saved without disturbing what another one holds.
 */
@Schema({ _id: false })
export class CookLogSettings {
  @ApiProperty({ type: [StampEntry] })
  @Prop({ type: [StampEntrySchema], default: () => defaultStamps() })
  stamps: StampEntry[];
}

export const CookLogSettingsSchema =
  SchemaFactory.createForClass(CookLogSettings);

/**
 * The tolerance a cook is off plan by before the Serve Plan says so, in
 * minutes, and the range one may be set to.
 *
 * Thirty minutes: half an hour either side of the pull-by time is the cushion a
 * cook can still absorb by holding the meat warm or pushing the pit, so it is
 * the point at which the news is worth a push notification. The floor is the
 * stepper's own step — a tolerance finer than the plan is edited in would be
 * off the moment either end moved — and the ceiling is three hours, past which
 * nothing short of a different dinner is off plan.
 */
export const DEFAULT_DRIFT_MIN = 30;
export const MIN_DRIFT_MIN = 15;
export const MAX_DRIFT_MIN = 180;

/**
 * The Serve Plan: the planner that works backwards from the time the food is
 * meant to hit the table, its off-schedule push, and what counts as off.
 *
 * Shipped on, unlike every alert block above it, because it is the cook screen
 * the plan is drawn on rather than a notification: an installation that reads
 * this document expects to see the planner, and the switch exists for the cook
 * who does not plan this way to remove it.
 *
 * `driftAlert` is nested under `enabled` in meaning as well as in the UI —
 * with the plan off there is no verdict to be off, so the alert cannot fire
 * whatever this says.
 */
@Schema({ _id: false })
export class ServePlanSettings {
  @ApiProperty()
  @Prop({ default: true })
  enabled: boolean;

  @ApiProperty()
  @Prop({ default: true })
  driftAlert: boolean;

  /**
   * How many minutes off the pull-by time, in either direction, count as off
   * plan. Defaulted from the one shipped tolerance above so a change to it
   * reaches newly written documents rather than being contradicted here.
   */
  @ApiProperty({ minimum: MIN_DRIFT_MIN, maximum: MAX_DRIFT_MIN })
  @Prop({ default: DEFAULT_DRIFT_MIN })
  driftMin: number;
}

export const ServePlanSettingsSchema =
  SchemaFactory.createForClass(ServePlanSettings);

/**
 * The single application settings document.
 *
 * Holds nothing the machine writes: armed flags, excursion counters and
 * fired-once markers live in the separate `AlertState` document, so alert
 * evaluation can never overwrite settings being edited in the UI.
 */
@Schema()
export class ApplicationSettings {
  @ApiProperty({ type: ChamberAlertSettings })
  @Prop({ type: ChamberAlertSettingsSchema, default: () => ({}) })
  chamber: ChamberAlertSettings;

  @ApiProperty({ type: FallingTemperatureAlertSettings })
  @Prop({ type: FallingTemperatureAlertSettingsSchema, default: () => ({}) })
  fallingTemperature: FallingTemperatureAlertSettings;

  @ApiProperty({ type: ProbeTargetAlertSettings })
  @Prop({ type: ProbeTargetAlertSettingsSchema, default: () => ({}) })
  probeTarget: ProbeTargetAlertSettings;

  @ApiProperty({ type: SmokeCompleteAlertSettings })
  @Prop({ type: SmokeCompleteAlertSettingsSchema, default: () => ({}) })
  smokeComplete: SmokeCompleteAlertSettings;

  @ApiProperty({ type: HeadsUpAlertSettings })
  @Prop({ type: HeadsUpAlertSettingsSchema, default: () => ({}) })
  headsUp: HeadsUpAlertSettings;

  @ApiProperty({ type: TargetPresets })
  @Prop({ type: TargetPresetsSchema, default: () => ({}) })
  targetPresets: TargetPresets;

  @ApiProperty({ type: AppearanceSettings })
  @Prop({ type: AppearanceSettingsSchema, default: () => ({}) })
  appearance: AppearanceSettings;

  @ApiProperty({ type: AutoStopSettings })
  @Prop({ type: AutoStopSettingsSchema, default: () => ({}) })
  autoStop: AutoStopSettings;

  @ApiProperty({ type: CookLogSettings })
  @Prop({ type: CookLogSettingsSchema, default: () => ({}) })
  cookLog: CookLogSettings;

  @ApiProperty({ type: ServePlanSettings })
  @Prop({ type: ServePlanSettingsSchema, default: () => ({}) })
  servePlan: ServePlanSettings;
}

export const ApplicationSettingsSchema =
  SchemaFactory.createForClass(ApplicationSettings);
