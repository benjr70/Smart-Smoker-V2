import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { OffPlanDirection } from './alert-engine';

export type AlertStateDocument = AlertState & Document;

/**
 * The machine-owned half of the notification feature: what the alert engine has
 * decided so far this session.
 *
 * Kept in its own document — never on the user's settings — because evaluation
 * writes it on every tick, and the previous implementation's habit of rewriting
 * the whole settings document to record a timestamp silently clobbered whatever
 * the user was typing in the settings page at that moment.
 *
 * It is scoped to a session by `smokeId`: clearing a smoke changes the current
 * smoke id, and state recorded against a different id is discarded rather than
 * carried into the next cook. That is what makes the next preheat silent again.
 */
@Schema()
export class AlertState {
  /** The smoke this bookkeeping belongs to. */
  @Prop()
  smokeId: string;

  /** Whether the chamber has reached its configured range at least once. */
  @Prop({ default: false })
  chamberArmed: boolean;

  /** When the current out-of-range excursion began; null while in range. */
  @Prop({ type: Date, default: null })
  chamberOutOfRangeSince: Date | null;

  /** Whether the current excursion has already produced an alert. */
  @Prop({ default: false })
  chamberAlertSent: boolean;

  /**
   * When the chamber was first found falling by the configured amount; null
   * while it is holding, rising, or falling by less than that. Persisted like
   * the excursion above, so a restart mid-cook measures the sustained window
   * from where the fall actually began rather than from the restart.
   */
  @Prop({ type: Date, default: null })
  chamberFallingSince: Date | null;

  /**
   * Whether the decline the chamber is currently in has already been announced.
   * Cleared by a tick that finds it no longer falling, which re-arms the alert;
   * scoped by `smokeId` like every marker here, so the next cook is told about
   * its own fire.
   */
  @Prop({ default: false })
  chamberFallingAlertSent: boolean;

  /**
   * The probe slots whose target has already been announced this session. Each
   * probe is told about once per cook; this is the marker that makes it once,
   * and being scoped to `smokeId` is what lets the same probe alert again on the
   * next cook.
   */
  @Prop({ type: [String], default: [] })
  probeTargetsReached: string[];

  /**
   * The probe slots the completion rule has seen reach their target this
   * session. Kept apart from `probeTargetsReached`, which records what was
   * announced and so stays empty while the Probe Target Reached alert is off:
   * completion has to know which meat is done whether or not the per-probe
   * alert is the one saying so.
   */
  @Prop({ type: [String], default: [] })
  smokeCompleteProbesDone: string[];

  /**
   * Whether this session has already been announced as complete. One per cook,
   * for the same reason and with the same `smokeId` scoping: the meat that
   * finished last weekend must not silence the next cook's completion.
   */
  @Prop({ default: false })
  smokeCompleteFired: boolean;

  /**
   * How many consecutive ticks each probe slot has been projected inside its
   * heads-up lead. Persisted rather than held in memory because the run is what
   * separates a projection that is settling from meat that is genuinely nearly
   * done, and a restart mid-cook must not confirm one on its first tick.
   */
  @Prop({ type: Object, default: () => ({}) })
  headsUpCounters: Record<string, number>;

  /**
   * The probe slots whose heads-up is spent this session — either announced, or
   * given up in silence because the meat reached its target first. One per
   * probe per cook, scoped by `smokeId` like the markers above, so the next cook
   * is warned about its own meat.
   */
  @Prop({ type: [String], default: [] })
  headsUpFired: string[];

  /**
   * How many consecutive ticks the Serve Plan has read off schedule. Persisted
   * like the heads-up run and for the same reason: a restart mid-cook must
   * confirm the drift again rather than page on its first tick.
   */
  @Prop({ default: 0 })
  offScheduleTicks: number;

  /**
   * Which way the current run of off-plan ticks is going — `early`, `behind`,
   * or null when the cook is not in one. The confirmation is per direction, so
   * a swing from behind to early starts a fresh crossing rather than confirming
   * a drift no two ticks agreed on.
   */
  @Prop({ type: String, default: null })
  offScheduleDirection: OffPlanDirection | null;

  /**
   * Whether the drift the cook is currently in has already been pushed. Cleared
   * by leaving that drift — back on plan, into a plan that cannot be judged, or
   * into a drift the other way — which re-arms the alert; and scoped by
   * `smokeId` like every marker above, so next weekend's cook is warned on its
   * own account.
   */
  @Prop({ default: false })
  offScheduleFired: boolean;
}

export const AlertStateSchema = SchemaFactory.createForClass(AlertState);
