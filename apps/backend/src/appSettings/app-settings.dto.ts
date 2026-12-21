import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_DRIFT_MIN,
  MAX_FALL_DEGREES,
  MAX_FALL_OVER_MINUTES,
  MIN_DRIFT_MIN,
  MIN_FALL_DEGREES,
  MIN_FALL_OVER_MINUTES,
  TargetSource,
} from './app-settings.schema';
import { AppearanceMode, ColorScheme } from './appearance';
import { MIN_AUTO_STOP_IDLE_HOURS } from './auto-stop-threshold';
import { MAX_STAMP_LABEL, STAMP_TONES, StampTone } from './stamp-catalogue';

/**
 * The chamber Temperature Alert as the settings page sends it: on or off, and
 * the range the chamber is expected to hold.
 */
export class ChamberAlertDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  low: number;

  @ApiProperty()
  @IsNumber()
  high: number;
}

/**
 * The Falling Temperature alert as the settings page sends it: on or off, how
 * far the chamber has to have fallen, and the span that fall is measured over.
 *
 * Both numbers are whole and bounded, and refused rather than clamped when they
 * are outside their range: they are the whole of what this alert means, and a
 * page left showing a sensitivity the backend is not alerting on would be lying
 * about when the push arrives.
 */
export class FallingTemperatureAlertDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ minimum: MIN_FALL_DEGREES, maximum: MAX_FALL_DEGREES })
  @IsInt()
  @Min(MIN_FALL_DEGREES)
  @Max(MAX_FALL_DEGREES)
  dropDegrees: number;

  @ApiProperty({
    minimum: MIN_FALL_OVER_MINUTES,
    maximum: MAX_FALL_OVER_MINUTES,
  })
  @IsInt()
  @Min(MIN_FALL_OVER_MINUTES)
  @Max(MAX_FALL_OVER_MINUTES)
  overMinutes: number;
}

/**
 * One probe's row as the settings page saves it.
 *
 * Deliberately no `name`: the name shown against the row is resolved from the
 * active cook's smoke profile and served on the read, so it is not the user's to
 * set — and the strict validation edge rejects a document that tries.
 */
export class ProbeTargetEntryDto {
  @ApiProperty()
  @IsString()
  slot: string;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsNumber()
  target: number;

  /**
   * Where that target came from. Optional: a client older than preset seeding
   * sends a row without it, which reads back as the shipped default — the same
   * thing an untouched row means.
   */
  @ApiProperty({ enum: ['default', 'preset', 'user'], required: false })
  @IsOptional()
  @IsIn(['default', 'preset', 'user'])
  targetSource?: TargetSource;

  /**
   * How many minutes before this probe reaches its target the cook wants to be
   * warned, or `null` for not at all.
   *
   * Optional, and `null` is how the row is cleared rather than a field left
   * out: a client that saves the whole row has to be able to say "no heads-up
   * on this probe", which an absent field cannot distinguish from an older
   * client that has never heard of the setting.
   *
   * Whole minutes, at least one and at most two hours: a lead of zero is the
   * alert the Probe Target Reached alert already sends, and one longer than the
   * projection is worth would fire in the first hour of a brisket.
   */
  @ApiProperty({ minimum: 1, maximum: 120, required: false, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  leadMinutes?: number | null;
}

/**
 * The default target temperature per meat category, as the settings page's
 * Default target temps card saves it.
 */
export class TargetPresetsDto {
  @ApiProperty()
  @IsNumber()
  beef: number;

  @ApiProperty()
  @IsNumber()
  pork: number;

  @ApiProperty()
  @IsNumber()
  poultry: number;

  /**
   * The temperature the Serve Plan's wrap milestone is measured against, edited
   * in the same card and saved in the same block.
   *
   * Optional, unlike the three beside it: a client older than this field sends
   * the card's block without it, and the strict edge would 400 a body missing a
   * required field — on a save that happens as the page is left, where the
   * refusal is a card's worth of edits lost with nobody looking. Absent reads
   * back as the shipped default.
   */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  wrapTemp?: number;
}

/**
 * The Serve Plan as the settings page's "During the cook" card saves it.
 *
 * The tolerance is refused rather than clamped when it is outside the range the
 * stepper offers: it is the whole of what "off plan" means, and a client left
 * showing a number the backend is not alerting on would be lying about when the
 * push arrives.
 */
export class ServePlanDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsBoolean()
  driftAlert: boolean;

  @ApiProperty({ minimum: MIN_DRIFT_MIN, maximum: MAX_DRIFT_MIN })
  @IsInt()
  @Min(MIN_DRIFT_MIN)
  @Max(MAX_DRIFT_MIN)
  driftMin: number;
}

/** The Probe Target Reached alert as the settings page sends it. */
export class ProbeTargetAlertDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ type: [ProbeTargetEntryDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProbeTargetEntryDto)
  probes: ProbeTargetEntryDto[];
}

/**
 * The Smoke Complete alert as the settings page sends it.
 *
 * Only a switch: the cook it describes is the probe watch list above, so there
 * is nothing else for the page to send and nothing here that could contradict
 * it.
 */
export class SmokeCompleteAlertDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

/**
 * The heads-up alert as the settings page sends it: a switch and nothing else.
 *
 * How long before each probe's target the cook wants warning is on the probe
 * row above, because it is per probe — a second copy of it here could only
 * disagree with the row the user is looking at.
 */
export class HeadsUpAlertDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

/**
 * The installation's appearance as a client sends it: the mode that was chosen,
 * and what that choice resolved to on the client writing it.
 *
 * That the two agree is checked in the service rather than here — it is a
 * relationship between the fields, not a fact about either one, and the same
 * rule has to hold for a block merged onto a stored document as for one that
 * arrived whole.
 */
export class AppearanceDto {
  @ApiProperty({ enum: ['light', 'dark', 'system'] })
  @IsIn(['light', 'dark', 'system'])
  mode: AppearanceMode;

  @ApiProperty({ enum: ['light', 'dark'] })
  @IsIn(['light', 'dark'])
  resolvedMode: ColorScheme;
}

/**
 * The auto-stop idle threshold as the settings screen sends it: how many hours
 * of silence mean the cook is over.
 *
 * A minimum of one hour rather than none: a threshold of zero (or below) would
 * make every cook stale the moment a reading was a second late, so the app
 * would stop live cooks and backdate their finish. The floor is refused here
 * rather than clamped, so a client that sends nonsense is told rather than
 * silently given a different setting from the one on its screen.
 */
export class AutoStopDto {
  @ApiProperty({ minimum: MIN_AUTO_STOP_IDLE_HOURS })
  @IsNumber()
  @Min(MIN_AUTO_STOP_IDLE_HOURS)
  idleHours: number;
}

/**
 * One stamp of the cook log, as the stamp editor sends it.
 *
 * Every field is required: the editor saves the whole list, so a stamp arriving
 * without its colour or its enabled flag is a client bug rather than a partial
 * edit, and storing it would leave a button nobody can account for. The rules
 * that are about the *list* — unique keys, the six defaults present, at most
 * twelve — are checked in the service, because they are facts about the
 * catalogue rather than about any one entry.
 */
export class StampEntryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  key: string;

  @ApiProperty({ minLength: 1, maxLength: MAX_STAMP_LABEL })
  @IsString()
  @Length(1, MAX_STAMP_LABEL)
  label: string;

  @ApiProperty({ enum: STAMP_TONES })
  @IsIn(STAMP_TONES as unknown as string[])
  tone: StampTone;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsBoolean()
  custom: boolean;
}

/** The cook log's stamps, as the settings page's editor saves them. */
export class CookLogDto {
  @ApiProperty({ type: [StampEntryDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StampEntryDto)
  stamps: StampEntryDto[];
}

/**
 * The application settings document.
 *
 * Carries only what the user owns. The machine's own bookkeeping (armed flags,
 * excursion timing, fired markers) is a separate document, so a save from the
 * settings page can never be a partial write of something evaluation also
 * touches.
 *
 * Every block is optional because the document has several independent writers:
 * the settings page saves the alerts, its Default target temps card saves the
 * presets, and a browser that repaints itself saves the appearance. Each sends
 * its own block and the service leaves the others alone.
 */
export class ApplicationSettingsDto {
  @ApiProperty({ type: ChamberAlertDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => ChamberAlertDto)
  chamber?: ChamberAlertDto;

  @ApiProperty({ type: FallingTemperatureAlertDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => FallingTemperatureAlertDto)
  fallingTemperature?: FallingTemperatureAlertDto;

  @ApiProperty({ type: ProbeTargetAlertDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => ProbeTargetAlertDto)
  probeTarget?: ProbeTargetAlertDto;

  @ApiProperty({ type: SmokeCompleteAlertDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => SmokeCompleteAlertDto)
  smokeComplete?: SmokeCompleteAlertDto;

  @ApiProperty({ type: HeadsUpAlertDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => HeadsUpAlertDto)
  headsUp?: HeadsUpAlertDto;

  @ApiProperty({ type: TargetPresetsDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => TargetPresetsDto)
  targetPresets?: TargetPresetsDto;

  @ApiProperty({ type: AppearanceDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => AppearanceDto)
  appearance?: AppearanceDto;

  @ApiProperty({ type: AutoStopDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => AutoStopDto)
  autoStop?: AutoStopDto;

  @ApiProperty({ type: CookLogDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => CookLogDto)
  cookLog?: CookLogDto;

  @ApiProperty({ type: ServePlanDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => ServePlanDto)
  servePlan?: ServePlanDto;
}
