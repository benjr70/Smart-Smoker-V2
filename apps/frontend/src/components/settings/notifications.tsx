import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import {
  Alert,
  AlertTitle,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import React, { useRef, useState } from 'react';
import {
  ChamberAlertSettings,
  FallingTemperatureAlertSettings,
  HeadsUpAlertSettings,
  NotificationSettings,
  ProbeTargetAlertSettings,
  ProbeTargetEntry,
  SmokeCompleteAlertSettings,
  defaultNotificationSettings,
  useCurrentResource,
} from '../../api';
import {
  BLOCKED_BANNER_BODY,
  BLOCKED_BANNER_TITLE,
  NOT_ENABLED_BANNER_ACTION,
  NOT_ENABLED_BANNER_BODY,
  NOT_ENABLED_BANNER_TITLE,
  UNSUPPORTED_BANNER_BODY,
  UNSUPPORTED_BANNER_TITLE,
  usePushNotifications,
} from '../../push';

/**
 * How long the chamber must stay outside its range before the backend alerts.
 * Stated here only to describe the behaviour in words; the rule itself lives in
 * the backend's alert engine.
 */
const SUSTAINED_EXCURSION_MINUTES = 2;

/** A temperature as the summary sentence and the mock spell it. */
const degrees = (value: number): string => `${value}°F`;

/**
 * What the current configuration will actually do, in a sentence — so the whole
 * arming/debounce behaviour can be confirmed without mentally simulating it.
 */
export const describeChamberAlert = (chamber: ChamberAlertSettings): string => {
  if (!chamber.enabled) {
    return 'Off — you will not be told when the chamber drifts out of range.';
  }
  return (
    `Once the chamber first reaches ${degrees(chamber.low)}–${degrees(chamber.high)}, ` +
    `you will be told if it stays outside that range for more than ` +
    `${SUSTAINED_EXCURSION_MINUTES} minutes. One alert per excursion.`
  );
};

/**
 * What the Falling Temperature alert will actually do, in a sentence — the two
 * numbers read back as the rule they configure, so "when would this page me"
 * needs no mental arithmetic over two fields.
 */
export const describeFallingTemperature = (falling: FallingTemperatureAlertSettings): string => {
  if (!falling.enabled) {
    return 'Off — you will not be told when the chamber starts falling.';
  }
  return (
    `You will be told when the chamber has fallen ${degrees(falling.dropDegrees)} or more ` +
    `over ${falling.overMinutes} minutes. One alert per decline.`
  );
};

/**
 * What the Probe Target Reached alert will actually do, in a sentence — naming
 * the probes it is watching, so "which probes am I being told about" needs no
 * cross-referencing of the rows above it.
 */
export const describeProbeTargets = (probeTarget: ProbeTargetAlertSettings): string => {
  if (!probeTarget.enabled) {
    return 'Off — you will not be told when a probe reaches its target.';
  }
  const watched = probeTarget.probes.filter(probe => probe.enabled);
  if (watched.length === 0) {
    return 'No probes are being watched — check one to be told when it is done.';
  }
  const names = watched.map(probe => `${probe.name} at ${degrees(probe.target)}`);
  return `You will be told once when each of ${listOf(names)} reaches its target.`;
};

/**
 * What the Smoke Complete alert will actually do, in a sentence. It is measured
 * against the probe watch list rather than anything of its own, so the sentence
 * names that list — and says so plainly when the list is empty, which is the one
 * configuration that looks armed and can never fire.
 */
export const describeSmokeComplete = (
  smokeComplete: SmokeCompleteAlertSettings,
  probeTarget: ProbeTargetAlertSettings
): string => {
  if (!smokeComplete.enabled) {
    return 'Off — you will not be told when the smoke is complete.';
  }
  const watched = probeTarget.probes.filter(probe => probe.enabled);
  if (watched.length === 0) {
    return 'No probes are being watched — check one, so there is a smoke to complete.';
  }
  const names = listOf(watched.map(probe => `${probe.name} at ${degrees(probe.target)}`));
  return watched.length === 1
    ? `You will be told once, when ${names} has reached its target.`
    : `You will be told once, when all of ${names} have reached their targets.`;
};

/**
 * What the heads-up alert will actually do, in a sentence — naming the probes
 * that carry a lead and how long each is, so "which of these will actually warn
 * me" needs no reading of three separate number fields.
 */
export const describeHeadsUp = (
  headsUp: HeadsUpAlertSettings,
  probeTarget: ProbeTargetAlertSettings
): string => {
  if (!headsUp.enabled) {
    return 'Off — you will not be told before a probe reaches its target.';
  }
  const warned = probeTarget.probes.filter(probe => probe.enabled && probe.leadMinutes !== null);
  if (warned.length === 0) {
    return 'No probe has a warning set — give a watched probe some minutes to be told before it is done.';
  }
  const names = warned.map(
    probe => `${probe.name} ${probe.leadMinutes} minutes before ${degrees(probe.target)}`
  );
  return `You will be told once about each of ${listOf(names)}.`;
};

/** `a`, `a and b`, `a, b and c` — as a person would say the list out loud. */
const listOf = (items: string[]): string =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/**
 * Read a temperature field. An empty or half-typed value stays out of the
 * settings (the previous number is kept) rather than being saved as NaN, which
 * the backend's strict validation would reject on unmount.
 */
const readTemperatureInput = (raw: string, fallback: number): number => {
  const parsed = Number(raw);
  return raw.trim() === '' || Number.isNaN(parsed) ? fallback : parsed;
};

/**
 * How far the chamber may be asked to have fallen, and over how long: the same
 * bounds the backend validates against. The floors keep the alert away from
 * thermocouple noise and from a span shorter than the two minutes the fall has
 * to hold for; the ceilings are a drop no cook would call a trend, and an hour,
 * past which the pit has cooled rather than started cooling.
 */
export const MIN_DROP_DEGREES = 5;
export const MAX_DROP_DEGREES = 100;
export const MIN_OVER_MINUTES = 5;
export const MAX_OVER_MINUTES = 60;

/**
 * What one of the Falling Temperature fields is worth saving as: a whole number
 * inside its bounds, or `null` while it is worth nothing — empty, half-typed,
 * fractional, out of range.
 *
 * Nothing else ever becomes a setting. This page saves the whole document when
 * it is left, and a value the backend refuses would fail that save silently,
 * taking every edit made beside it down with it.
 *
 * Only what is kept to be saved is judged this way. What is on screen is
 * whatever was typed (see the drafts below), because a number is typed one
 * digit at a time and the first digit of almost every value these fields accept
 * is itself out of bounds: 25 begins as 2, which is below the shallowest fall
 * on offer. A field showing only numbers it would save cannot be typed into.
 *
 * This — a draft, bounds judged on the whole of it, and the displaced number
 * given back — is the shape for a field the backend bounds. The chamber range
 * and probe-lead fields beside it keep their simpler per-keystroke reads
 * because nothing they can be typed as is refused: the range is validated as a
 * number and nothing more, and an unparseable lead is a decision of its own.
 */
const readBoundedWholeInput = (raw: string, min: number, max: number): number | null => {
  const parsed = Number(raw);
  const acceptable =
    raw.trim() !== '' && Number.isInteger(parsed) && parsed >= min && parsed <= max;
  return acceptable ? parsed : null;
};

/**
 * One Falling Temperature field mid-edit: what it is showing, and the number it
 * was showing when the editing began.
 *
 * The second half is what makes a rejected value cost nothing. A number is
 * typed one digit at a time and the setting follows each keystroke it could
 * save, so 250 banks 25 on its way past and 12.5 banks 12 — each a number these
 * fields accept, and neither one the cook asked for. The field it was typed
 * into remembers what it displaced, and puts it back the moment the finished
 * value turns out to be one the alert cannot use.
 */
interface FieldEdit {
  /** What the field is showing, exactly as typed. */
  raw: string;
  /** The setting this edit displaced, to be restored if it comes to nothing. */
  displaced: number;
}

type FallingEdits = { dropDegrees: FieldEdit | null; overMinutes: FieldEdit | null };

const NO_FALLING_EDITS: FallingEdits = { dropDegrees: null, overMinutes: null };

/**
 * The settings as they should be stored, with each unfinished Falling
 * Temperature edit resolved: a field whose typed value the alert cannot use
 * gives back the number it displaced.
 *
 * This runs on the save as well as on leaving a field, because the two are not
 * the same gesture: a cook can type into a field and go straight to the bottom
 * bar, and the page saves the whole document as it unmounts.
 */
export const settleFallingEdits = (
  settings: NotificationSettings,
  edits: FallingEdits
): NotificationSettings => {
  const settled = (field: 'dropDegrees' | 'overMinutes', min: number, max: number): number => {
    const edit = edits[field];
    return edit !== null && readBoundedWholeInput(edit.raw, min, max) === null
      ? edit.displaced
      : settings.fallingTemperature[field];
  };
  return {
    ...settings,
    fallingTemperature: {
      ...settings.fallingTemperature,
      dropDegrees: settled('dropDegrees', MIN_DROP_DEGREES, MAX_DROP_DEGREES),
      overMinutes: settled('overMinutes', MIN_OVER_MINUTES, MAX_OVER_MINUTES),
    },
  };
};

/**
 * The change a keystroke in a probe's target field makes.
 *
 * A temperature the user typed is theirs, and the row says so: the backend
 * seeds a session's probes from the meat being cooked and only ever over a
 * target nobody chose, and the number alone cannot tell the two apart — a
 * hand-typed 203 looks exactly like the default.
 *
 * A field that is empty or half-typed is not a temperature yet. It keeps the
 * number the row already had and leaves the provenance alone, so clearing the
 * field to retype and then thinking better of it does not silently pin the
 * probe out of seeding for every cook after it.
 */
const readTargetEdit = (raw: string, probe: ProbeTargetEntry): Partial<ProbeTargetEntry> => {
  const parsed = Number(raw);
  return raw.trim() === '' || Number.isNaN(parsed)
    ? { target: probe.target }
    : { target: parsed, targetSource: 'user' };
};

/**
 * How much warning a probe may be given, in minutes: at least one, at most two
 * hours. The same bounds the backend validates against — a lead of zero is the
 * alert that fires when the meat is done, which already exists, and one longer
 * than a projection is worth would fire in the first hour of a brisket.
 */
export const MIN_LEAD_MINUTES = 1;
export const MAX_LEAD_MINUTES = 120;

/**
 * The change a keystroke in a probe's heads-up field makes.
 *
 * An empty field is the row saying "no heads-up on this probe", which is a
 * decision and is saved as one — unlike the target beside it, which always has
 * to be some temperature. It is read off a text field rather than a number one
 * for exactly that reason: a number input reports a half-typed entry — a lone
 * minus sign, a stray 'e' — as an empty value, and a cook mistyping over a
 * configured lead would have it deleted instead of rejected.
 *
 * Anything else that is not a whole number of minutes inside the bounds above
 * leaves the row exactly as it was, and never becomes a setting: this page
 * saves the whole document when it is left, and a lead the backend refuses
 * would fail that save silently — taking the target and watch-list edits made
 * beside it down with it.
 */
const readLeadEdit = (raw: string, probe: ProbeTargetEntry): Partial<ProbeTargetEntry> => {
  if (raw.trim() === '') {
    return { leadMinutes: null };
  }
  const parsed = Number(raw);
  const acceptable =
    Number.isInteger(parsed) && parsed >= MIN_LEAD_MINUTES && parsed <= MAX_LEAD_MINUTES;
  return { leadMinutes: acceptable ? parsed : probe.leadMinutes };
};

export function NotificationsCard(): JSX.Element {
  // Read by the save below, which is the closure this page unmounts with: the
  // fields being typed into when the cook leaves are resolved as it goes out.
  const fallingEdits = useRef<FallingEdits>(NO_FALLING_EDITS);

  const [settings, setSettings] = useCurrentResource<NotificationSettings>({
    initialValue: defaultNotificationSettings(),
    load: client => client.notifications.getSettings(),
    save: (client, value) =>
      client.notifications.saveSettings(settleFallingEdits(value, fallingEdits.current)),
    loadErrorMessage: 'Could not load notification settings.',
    saveErrorMessage: 'Could not save notification settings.',
  });
  const { permission, enabling, enable, sendTest, sending } = usePushNotifications();

  const updateChamber = (change: Partial<ChamberAlertSettings>) =>
    setSettings(current => ({ ...current, chamber: { ...current.chamber, ...change } }));

  const updateFallingTemperature = (change: Partial<FallingTemperatureAlertSettings>) =>
    setSettings(current => ({
      ...current,
      fallingTemperature: { ...current.fallingTemperature, ...change },
    }));

  /**
   * What each Falling Temperature field is showing while it is being typed
   * into, or `null` when it is showing the stored number.
   *
   * The edit is resolved when the field is left, so the number then on screen
   * is the one that will be stored — never a different one saved out of sight.
   */
  const [fallingDraft, setFallingDraft] = useState<FallingEdits>(NO_FALLING_EDITS);
  fallingEdits.current = fallingDraft;

  /** A keystroke in one of those fields: shown as typed, saved only if valid. */
  const editFallingTemperature = (
    field: 'dropDegrees' | 'overMinutes',
    raw: string,
    min: number,
    max: number
  ) => {
    const displaced = fallingDraft[field]?.displaced ?? settings.fallingTemperature[field];
    setFallingDraft(current => ({ ...current, [field]: { raw, displaced } }));
    const value = readBoundedWholeInput(raw, min, max);
    if (value !== null) {
      updateFallingTemperature({ [field]: value });
    }
  };

  /**
   * Leaving a field ends its edit: the stored number comes back on screen, and
   * a value the alert cannot use gives back the one it displaced on the way
   * through — 250 does not leave 25 behind as the setting.
   */
  const settleFallingTemperature = (
    field: 'dropDegrees' | 'overMinutes',
    min: number,
    max: number
  ) => {
    const edit = fallingDraft[field];
    setFallingDraft(current => ({ ...current, [field]: null }));
    if (edit !== null && readBoundedWholeInput(edit.raw, min, max) === null) {
      updateFallingTemperature({ [field]: edit.displaced });
    }
  };

  const updateProbeTarget = (change: Partial<ProbeTargetAlertSettings>) =>
    setSettings(current => ({
      ...current,
      probeTarget: { ...current.probeTarget, ...change },
    }));

  /** Change one probe's row, leaving every other row exactly as it was. */
  const updateProbe = (slot: string, change: Partial<ProbeTargetEntry>) =>
    setSettings(current => ({
      ...current,
      probeTarget: {
        ...current.probeTarget,
        probes: current.probeTarget.probes.map(probe =>
          probe.slot === slot ? { ...probe, ...change } : probe
        ),
      },
    }));

  const updateSmokeComplete = (change: Partial<SmokeCompleteAlertSettings>) =>
    setSettings(current => ({
      ...current,
      smokeComplete: { ...current.smokeComplete, ...change },
    }));

  const updateHeadsUp = (change: Partial<HeadsUpAlertSettings>) =>
    setSettings(current => ({ ...current, headsUp: { ...current.headsUp, ...change } }));

  /**
   * Switching an alert on is the user gesture the permission prompt needs, so
   * the setting is recorded and the browser is enlisted in the same handler.
   * Every alert routes through here: whichever one the user reaches for first
   * has to be the one that asks, or the single alert they chose would sit there
   * armed against a browser that was never enlisted.
   *
   * The setting is saved either way: a user who unblocks notifications later
   * should find the alert they configured still switched on.
   */
  const setAlertEnabled = (enabled: boolean, record: (change: { enabled: boolean }) => void) => {
    record({ enabled });
    if (enabled) {
      void enable();
    }
  };

  const { chamber, fallingTemperature, probeTarget, smokeComplete, headsUp } = settings;
  // The mock tags the first watched probe with the cook's ETA. Which probe that
  // is follows from the watch list, so it is derived here rather than stored.
  const firstWatchedSlot = probeTarget.probes.find(probe => probe.enabled)?.slot;
  // Any alert switched on is something this browser is expected to deliver, so
  // any of them is reason enough to offer the way in below. Reading only the
  // chamber alert would strand a smoker whose alerts are all about the meat.
  const anyAlertEnabled =
    chamber.enabled ||
    fallingTemperature.enabled ||
    probeTarget.enabled ||
    smokeComplete.enabled ||
    headsUp.enabled;

  return (
    // No spacing wrapper: the settings page stacks its cards and owns the gap
    // between them.
    <Card data-testid="settings-notifications-card">
      <CardContent>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2" fontWeight={700}>
            Notifications
          </Typography>

          {permission === 'unsupported' && (
            <Alert severity="info" data-testid="settings-push-unsupported">
              <AlertTitle>{UNSUPPORTED_BANNER_TITLE}</AlertTitle>
              {UNSUPPORTED_BANNER_BODY}
            </Alert>
          )}

          {/* An alert switched on elsewhere arrives already on here, so there is
              no off→on toggle left to carry the prompt. This is that gesture.
              Hidden while a chain is running, so switching an alert on does not
              flash a "not set up" banner at the user mid-prompt. */}
          {permission === 'default' && anyAlertEnabled && !enabling && (
            <Alert severity="info" data-testid="settings-push-not-enabled">
              <AlertTitle>{NOT_ENABLED_BANNER_TITLE}</AlertTitle>
              <Stack alignItems="flex-start" spacing={1}>
                <span>{NOT_ENABLED_BANNER_BODY}</span>
                <Button
                  variant="outlined"
                  color="inherit"
                  size="small"
                  onClick={() => void enable()}
                >
                  {NOT_ENABLED_BANNER_ACTION}
                </Button>
              </Stack>
            </Alert>
          )}

          {permission === 'denied' && (
            // Severity, not a hand-picked colour: the palette comes from the
            // shared theme so this reads correctly in either colour scheme.
            <Alert severity="warning" data-testid="settings-push-blocked">
              <AlertTitle>{BLOCKED_BANNER_TITLE}</AlertTitle>
              {BLOCKED_BANNER_BODY}
            </Alert>
          )}

          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
            <Stack>
              <Typography variant="body1" fontWeight={600}>
                Temperature Alert
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Tell me when the fire is dying or running away.
              </Typography>
            </Stack>
            <Switch
              checked={chamber.enabled}
              onChange={event => setAlertEnabled(event.target.checked, updateChamber)}
              // The accessible name is the handle every caller uses — component
              // tests and the end-to-end suite alike — so the control needs no
              // test-only attribute of its own.
              inputProps={{ 'aria-label': 'Temperature Alert' }}
            />
          </Stack>

          {/* Detail controls appear only for an alert that is switched on, so
              the page is not a wall of inputs that do nothing. */}
          {chamber.enabled && (
            <Stack direction="row" spacing={2} data-testid="settings-chamber-range">
              <TextField
                label="Low"
                type="number"
                size="small"
                variant="outlined"
                value={chamber.low}
                onChange={event =>
                  updateChamber({ low: readTemperatureInput(event.target.value, chamber.low) })
                }
                inputProps={{ 'data-testid': 'settings-chamber-low' }}
                sx={{ width: '50%' }}
              />
              <TextField
                label="High"
                type="number"
                size="small"
                variant="outlined"
                value={chamber.high}
                onChange={event =>
                  updateChamber({ high: readTemperatureInput(event.target.value, chamber.high) })
                }
                inputProps={{ 'data-testid': 'settings-chamber-high' }}
                sx={{ width: '50%' }}
              />
            </Stack>
          )}

          <Typography variant="body2" color="text.secondary" data-testid="settings-chamber-summary">
            {describeChamberAlert(chamber)}
          </Typography>

          {/* Under the Temperature Alert, because it is the same chamber told
              about earlier: this one speaks while the pit is still in range. */}
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
            <Stack>
              <Typography variant="body1" fontWeight={600}>
                Falling Temperature
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Tell me when the chamber starts dropping.
              </Typography>
            </Stack>
            <Switch
              checked={fallingTemperature.enabled}
              onChange={event => setAlertEnabled(event.target.checked, updateFallingTemperature)}
              inputProps={{ 'aria-label': 'Falling Temperature' }}
            />
          </Stack>

          {fallingTemperature.enabled && (
            <Stack direction="row" spacing={2} data-testid="settings-falling-temperature-fields">
              <TextField
                label="Drop (°F)"
                type="number"
                size="small"
                variant="outlined"
                value={fallingDraft.dropDegrees?.raw ?? String(fallingTemperature.dropDegrees)}
                onChange={event =>
                  editFallingTemperature(
                    'dropDegrees',
                    event.target.value,
                    MIN_DROP_DEGREES,
                    MAX_DROP_DEGREES
                  )
                }
                onBlur={() =>
                  settleFallingTemperature('dropDegrees', MIN_DROP_DEGREES, MAX_DROP_DEGREES)
                }
                inputProps={{
                  'data-testid': 'settings-falling-drop',
                  min: MIN_DROP_DEGREES,
                  max: MAX_DROP_DEGREES,
                }}
                sx={{ width: '50%' }}
              />
              <TextField
                label="Over (minutes)"
                type="number"
                size="small"
                variant="outlined"
                value={fallingDraft.overMinutes?.raw ?? String(fallingTemperature.overMinutes)}
                onChange={event =>
                  editFallingTemperature(
                    'overMinutes',
                    event.target.value,
                    MIN_OVER_MINUTES,
                    MAX_OVER_MINUTES
                  )
                }
                onBlur={() =>
                  settleFallingTemperature('overMinutes', MIN_OVER_MINUTES, MAX_OVER_MINUTES)
                }
                inputProps={{
                  'data-testid': 'settings-falling-over',
                  min: MIN_OVER_MINUTES,
                  max: MAX_OVER_MINUTES,
                }}
                sx={{ width: '50%' }}
              />
            </Stack>
          )}

          <Typography
            variant="body2"
            color="text.secondary"
            data-testid="settings-falling-temperature-summary"
          >
            {describeFallingTemperature(fallingTemperature)}
          </Typography>

          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
            <Stack>
              <Typography variant="body1" fontWeight={600}>
                Probe Target Reached
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Tell me when the meat is done.
              </Typography>
            </Stack>
            <Switch
              checked={probeTarget.enabled}
              onChange={event => setAlertEnabled(event.target.checked, updateProbeTarget)}
              inputProps={{ 'aria-label': 'Probe Target Reached' }}
            />
          </Stack>

          {/* The watch list is what both probe alerts are measured against, so
              it is shown for either of them: a Smoke Complete alert switched on
              by itself would otherwise have no way to be told what to wait for. */}
          {(probeTarget.enabled || smokeComplete.enabled || headsUp.enabled) && (
            <Stack spacing={1} data-testid="settings-probe-rows">
              {probeTarget.probes.map(probe => (
                <ProbeRow
                  key={probe.slot}
                  probe={probe}
                  showEta={probe.slot === firstWatchedSlot}
                  // How long before a probe is done is only worth asking about
                  // while the alert that reads it is switched on — and only on
                  // a row it could fire about: the engine warns about watched
                  // probes alone, so a lead taken from an unwatched row would
                  // store an alert that can never arrive.
                  showLead={headsUp.enabled && probe.enabled}
                  onChange={change => updateProbe(probe.slot, change)}
                />
              ))}
            </Stack>
          )}

          <Typography
            variant="body2"
            color="text.secondary"
            data-testid="settings-probe-target-summary"
          >
            {describeProbeTargets(probeTarget)}
          </Typography>

          {/* No detail controls: what counts as complete is the watch list
              above, so there is nothing else here to configure. */}
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
            <Stack>
              <Typography variant="body1" fontWeight={600}>
                Smoke Complete
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Tell me when every probe I am watching has hit its target.
              </Typography>
            </Stack>
            <Switch
              checked={smokeComplete.enabled}
              onChange={event => setAlertEnabled(event.target.checked, updateSmokeComplete)}
              inputProps={{ 'aria-label': 'Smoke Complete' }}
            />
          </Stack>

          <Typography
            variant="body2"
            color="text.secondary"
            data-testid="settings-smoke-complete-summary"
          >
            {describeSmokeComplete(smokeComplete, probeTarget)}
          </Typography>

          {/* The lead each probe is warned by is on its row above, beside the
              target it is measured against, rather than repeated here. */}
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
            <Stack>
              <Typography variant="body1" fontWeight={600}>
                Heads-Up
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Tell me before the meat is done, so I can be there for it.
              </Typography>
            </Stack>
            <Switch
              checked={headsUp.enabled}
              onChange={event => setAlertEnabled(event.target.checked, updateHeadsUp)}
              inputProps={{ 'aria-label': 'Heads-Up' }}
            />
          </Stack>

          <Typography
            variant="body2"
            color="text.secondary"
            data-testid="settings-heads-up-summary"
          >
            {describeHeadsUp(headsUp, probeTarget)}
          </Typography>

          {/* Only worth offering once a notification could actually arrive: in
              any other permission state this control can only ever report the
              same failure the banner above already explains. Held back until
              the enabling chain finishes too — offered mid-subscribe it would
              start a second one against the same registration. */}
          {permission === 'granted' && !enabling && (
            <Button
              variant="outlined"
              startIcon={<NotificationsActiveIcon />}
              disabled={sending}
              onClick={sendTest}
              sx={{ alignSelf: 'flex-start' }}
            >
              Send Test Notification
            </Button>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

/**
 * One probe's row: watch it or not, what this cook calls it, and the
 * temperature its meat is done at.
 *
 * The name is read-only here — it is resolved from the active cook's smoke
 * profile and is edited on the smoke step, not in settings.
 */
const ProbeRow = ({
  probe,
  showEta,
  showLead,
  onChange,
}: {
  probe: ProbeTargetEntry;
  showEta: boolean;
  showLead: boolean;
  onChange: (change: Partial<ProbeTargetEntry>) => void;
}): JSX.Element => (
  <Stack
    direction="row"
    alignItems="center"
    spacing={1}
    data-testid={`settings-probe-row-${probe.slot}`}
  >
    <Checkbox
      checked={probe.enabled}
      onChange={event => onChange({ enabled: event.target.checked })}
      inputProps={{ 'aria-label': `Watch ${probe.name}` }}
    />
    <Typography variant="body2" sx={{ flexGrow: 1 }}>
      {probe.name}
    </Typography>
    {/* The mock tags the first watched probe with the cook's ETA. The tag marks
        which probe the estimate is taken to — the cook screen and the
        touchscreen both say when it will get there — rather than repeating a
        time that belongs beside the cook. */}
    {showEta && <Chip size="small" label="ETA" data-testid="settings-probe-eta" />}
    <TextField
      label={`${probe.name} target`}
      type="number"
      size="small"
      variant="outlined"
      value={probe.target}
      onChange={event => onChange(readTargetEdit(event.target.value, probe))}
      inputProps={{ 'data-testid': `settings-probe-target-${probe.slot}` }}
      sx={{ width: 120 }}
    />
    {showLead && (
      <TextField
        label={`${probe.name} heads-up minutes`}
        // Text, not number: this is the one field whose empty value is itself a
        // setting, and a number input hands over an empty value for anything it
        // cannot parse — so a mistyped character would read as "no heads-up on
        // this probe" and delete a lead the cook configured. As text the
        // keystroke arrives as typed and is simply refused.
        type="text"
        size="small"
        variant="outlined"
        // Empty rather than a number when there is no heads-up: a zero in the
        // box would read as a setting, and this row has none.
        value={probe.leadMinutes ?? ''}
        onChange={event => onChange(readLeadEdit(event.target.value, probe))}
        inputProps={{
          'data-testid': `settings-probe-lead-${probe.slot}`,
          // The field takes minutes, so phones offer the digits keyboard even
          // though the field itself is text.
          inputMode: 'numeric',
          'aria-valuemin': MIN_LEAD_MINUTES,
          'aria-valuemax': MAX_LEAD_MINUTES,
        }}
        sx={{ width: 120 }}
      />
    )}
  </Stack>
);
