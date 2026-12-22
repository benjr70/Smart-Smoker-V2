import { test } from '@playwright/test';
import { BackendFixture } from '../src/api/backend-fixture';
import { FrontendApp } from '../src/pageObjects/FrontendApp';

/**
 * Secondary flow: settings persistence. `@deployed`-safe — notification
 * settings are global config, so the fixture snapshots the chamber range that
 * existed before this run and restores it on cleanup.
 *
 * A chamber Temperature Alert range changed in Settings survives a full page
 * reload. The settings card persists on unmount, so the change is committed by
 * leaving the tab and the reload then reads it back from the backend. This
 * asserts persistence only — no alert evaluation or push delivery is exercised.
 */
test(
  'settings: a changed chamber alert range persists across reload',
  { tag: '@deployed' },
  async ({ page }) => {
    const fixture = new BackendFixture();
    const seeded = await fixture.seedChamberAlert({ low: 210, high: 260 });
    const changed = { low: seeded.low - 5, high: seeded.high + 5 };

    const frontend = new FrontendApp(page);
    try {
      await frontend.goto();

      await frontend.openSettings();
      await frontend.expectChamberRange(seeded);

      await frontend.setChamberRange(changed);
      await frontend.expectChamberRange(changed);
      // Leaving Settings unmounts the card, which is what persists the change.
      await frontend.leaveSettings();

      await frontend.reload();
      await frontend.openSettings();
      await frontend.expectChamberRange(changed);
    } finally {
      await fixture.cleanup();
    }
  }
);

/**
 * With both chamber alerts switched on, the Falling Temperature fields are the
 * last thing on the Notifications card and land at the bottom of the viewport —
 * where a floating field label painted over the fixed bar swallowed the tap
 * meant for it. Leaving Settings is how the page saves, so in that state the
 * settings could not be committed at all without scrolling first.
 */
test(
  'settings: the bottom bar takes the tap that saves, with both chamber alerts on',
  { tag: '@deployed' },
  async ({ page }) => {
    const fixture = new BackendFixture();
    await fixture.seedChamberAlert({ low: 215, high: 295 });
    const seeded = await fixture.seedFallingTemperature({ dropDegrees: 15, overMinutes: 20 });
    const changed = { dropDegrees: seeded.dropDegrees + 5, overMinutes: seeded.overMinutes };

    const frontend = new FrontendApp(page);
    try {
      await frontend.goto();

      await frontend.openSettings();
      await frontend.setFallingSensitivity(changed);

      // Nothing is scrolled: the bar is tapped where the page opens it.
      await frontend.expectBottomBarTakesTaps();
      await frontend.leaveSettings();

      await frontend.reload();
      await frontend.openSettings();
      await frontend.expectFallingSensitivity(changed);
    } finally {
      await fixture.cleanup();
    }
  }
);

/**
 * The other half of that: a sensitivity the backend would refuse must not be
 * banked on its way through. Typed one keystroke at a time, 250 is 25 after two
 * of them — a depth the alert would happily accept and nobody asked for — so
 * the field has to give back what it displaced once the whole value turns out
 * to be rejected, and the edits made beside it still have to be saved.
 */
test(
  'settings: a rejected falling-temperature sensitivity leaves the stored one alone',
  { tag: '@deployed' },
  async ({ page }) => {
    const fixture = new BackendFixture();
    const range = await fixture.seedChamberAlert({ low: 210, high: 260 });
    const seeded = await fixture.seedFallingTemperature({ dropDegrees: 15, overMinutes: 20 });
    const changedRange = { low: range.low, high: range.high + 5 };

    const frontend = new FrontendApp(page);
    try {
      await frontend.goto();

      await frontend.openSettings();
      // An edit beside it, which a refused save would take down with it.
      await frontend.setChamberRange(changedRange);
      // 250 is deeper than any fall on offer — and 25 is not.
      await frontend.typeFallingDrop('250');
      await frontend.leaveSettings();

      await frontend.reload();
      await frontend.openSettings();
      await frontend.expectFallingSensitivity(seeded);
      await frontend.expectChamberRange(changedRange);
    } finally {
      await fixture.cleanup();
    }
  }
);

/**
 * The same persistence, for the Falling Temperature alert's own two fields. It
 * is the one alert whose settings are refused by the backend when they are out
 * of bounds, so "the page saved what it showed" is worth proving against a real
 * backend rather than a fake.
 */
test(
  'settings: a changed falling-temperature sensitivity persists across reload',
  { tag: '@deployed' },
  async ({ page }) => {
    const fixture = new BackendFixture();
    const seeded = await fixture.seedFallingTemperature({ dropDegrees: 15, overMinutes: 20 });
    const changed = { dropDegrees: seeded.dropDegrees + 5, overMinutes: seeded.overMinutes + 10 };

    const frontend = new FrontendApp(page);
    try {
      await frontend.goto();

      await frontend.openSettings();
      await frontend.expectFallingSensitivity(seeded);

      await frontend.setFallingSensitivity(changed);
      await frontend.expectFallingSensitivity(changed);
      // Leaving Settings unmounts the card, which is what persists the change.
      await frontend.leaveSettings();

      await frontend.reload();
      await frontend.openSettings();
      await frontend.expectFallingSensitivity(changed);
    } finally {
      await fixture.cleanup();
    }
  }
);
