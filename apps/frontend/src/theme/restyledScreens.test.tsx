/**
 * Every screen is recoloured to the design's palette, in both schemes.
 *
 * The screens are rendered the way the application root renders them — inside
 * the colour-scheme provider, with the design's palette applied — and each
 * assertion is about a colour the browser computes, because that is what the
 * user actually sees. A screen that still carried a colour of its own would
 * report the same value under both schemes and fail the dark half.
 */
import { Experimental_CssVarsProvider as CssVarsProvider, useColorScheme } from '@mui/material';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { ApiClientProvider, SnackbarProvider, createApiClient } from '../api';
import { createFakeBackend } from '../api/fakeBackend';
import { PostSmoke, PreSmoke, SmokeHistory, SmokeProfile, rating } from '../api/types';
import { SmokeSessionProvider } from 'smoke-session/src/react';
import { FakeCloudSocket, FakeSessionApi, SteppingClock } from 'smoke-session/src/testing';
import { PaletteTokens } from 'theme/src';
import { BottomBar } from '../components/bottomBar/bottombar';
import { History } from '../components/history/history';
import { Smoke } from '../components/smoke/smoke';
import { PostSmokeStep } from '../components/smoke/postSmokeStep/PostSmokeStep';
import { SmokeStepView } from '../components/smoke/smokeStep/smokeStep';
import { PostSmokeSection } from '../components/history/smokeReview/PostSmokeSection';
import { PreSmokeSection } from '../components/history/smokeReview/PreSmokeSection';
import { RatingsCard } from '../components/history/smokeCards/ratingsCard';
import { SmokeSection } from '../components/history/smokeReview/SmokeSection';
import { Screens, WeightUnits } from '../components/common/interfaces/enums';
import { DesignSurface, appTheme, carbonDark, carbonLight } from './index';

/** The four lines the chart draws, in the order it draws them. */
const seriesStrokes = (container: HTMLElement): (string | null)[] =>
  Array.from(container.querySelectorAll('path[data-series]')).map(line =>
    line.getAttribute('stroke')
  );

/** The panel the plot is drawn on: the first thing the chart paints. */
const chartPanel = (container: HTMLElement): string | null =>
  container.querySelector('svg rect')?.getAttribute('fill') ?? null;

/** The colour the chart in this render actually strokes a series with. */
const strokeOf = (container: HTMLElement, series: string): string => {
  const stroke = container.querySelector(`path[data-series="${series}"]`)?.getAttribute('stroke');
  if (!stroke) throw new Error(`the chart drew no ${series} line`);
  return stroke;
};

/** A screen, mounted and themed exactly as the application root mounts it. */
const renderUnder = (scheme: 'light' | 'dark', ui: JSX.Element) => {
  localStorage.clear();
  const client = createApiClient(createFakeBackend({ history: [historyRow()] }));

  return render(
    <CssVarsProvider theme={appTheme} defaultMode={scheme}>
      <DesignSurface>
        <ApiClientProvider client={client}>
          <SnackbarProvider>{ui}</SnackbarProvider>
        </ApiClientProvider>
      </DesignSurface>
    </CssVarsProvider>
  );
};

const historyRow = (): SmokeHistory => ({
  name: 'Brisket',
  meatType: 'Brisket',
  weight: '12',
  weightUnit: 'lbs',
  woodType: 'Hickory',
  date: '2023-07-15',
  smokeId: 'smoke-1',
  overAllRating: '5',
  durationMs: 6 * 60 * 60 * 1000,
  notes: [],
});

describe('the history list', () => {
  it('paints its cards the dark surface when the dark scheme is in effect', async () => {
    renderUnder('dark', <History />);

    expect(await screen.findByTestId('smoke-card')).toHaveStyle({
      backgroundColor: carbonDark.surface,
    });
  });

  it('paints them the light surface when the light scheme is in effect', async () => {
    renderUnder('light', <History />);

    expect(await screen.findByTestId('smoke-card')).toHaveStyle({
      backgroundColor: carbonLight.surface,
    });
  });
});

/**
 * The sections of the history detail take their card surface from the shared
 * theme rather than painting one of their own, so each follows the scheme like
 * everything else.
 */
const reviewCards: [string, JSX.Element][] = [
  [
    'review-presmoke-section',
    <PreSmokeSection preSmoke={preSmoke()} woodType="Hickory" key="pre" />,
  ],
  [
    'review-smoke-section',
    <SmokeSection smokeProfile={smokeProfile()} temps={[]} timeline={null} key="smoke" />,
  ],
  ['review-postsmoke-section', <PostSmokeSection postSmoke={postSmoke()} key="post" />],
  ['review-ratings-card', <RatingsCard ratings={ratings()} key="ratings" />],
];

describe.each(reviewCards)('the history detail card %s', (testId, card) => {
  it('is painted the dark surface when the dark scheme is in effect', () => {
    renderUnder('dark', card);

    expect(screen.getByTestId(testId)).toHaveStyle({ backgroundColor: carbonDark.surface });
  });

  it('is painted the light surface when the light scheme is in effect', () => {
    renderUnder('light', card);

    expect(screen.getByTestId(testId)).toHaveStyle({ backgroundColor: carbonLight.surface });
  });
});

/**
 * The legend on the history detail names each probe beside the chart, and the
 * swatch by the name is the key to the plot: it must be the very colour the
 * chart strokes that probe's line in, or the legend identifies nothing. The
 * assertion reads the stroke off the rendered chart rather than naming a hex,
 * so the two cannot drift apart again. The name itself stays in text colour:
 * two of the light chart colours do not clear the contrast threshold for
 * small text on a card.
 */
describe('the history detail’s probe legend', () => {
  const swatches: [string, keyof PaletteTokens['chart']][] = [
    ['probe-legend-swatch-chamber', 'chamber'],
    ['probe-legend-swatch-probe1', 'probe1'],
    ['probe-legend-swatch-probe2', 'probe2'],
    ['probe-legend-swatch-probe3', 'probe3'],
  ];

  it.each(swatches)('paints %s in the very colour the dark chart draws it', (testId, probe) => {
    const { container } = renderUnder(
      'dark',
      <SmokeSection smokeProfile={smokeProfile()} temps={[]} timeline={null} />
    );

    expect(screen.getByTestId(testId)).toHaveStyle({
      backgroundColor: strokeOf(container, probe),
    });
    expect(strokeOf(container, probe)).toBe(carbonDark.chart[probe]);
  });

  it.each(swatches)('paints %s in the very colour the light chart draws it', (testId, probe) => {
    const { container } = renderUnder(
      'light',
      <SmokeSection smokeProfile={smokeProfile()} temps={[]} timeline={null} />
    );

    expect(screen.getByTestId(testId)).toHaveStyle({
      backgroundColor: strokeOf(container, probe),
    });
    expect(strokeOf(container, probe)).toBe(carbonLight.chart[probe]);
  });
});

/**
 * The chart is a surface like any other: it used to paint itself a light-grey
 * panel and draw the light probe colours whatever the scheme, which on a dark
 * screen left a pale block with axis labels all but invisible against it. Every
 * colour it draws with comes from the scheme in effect now — and it is drawn
 * here rather than stubbed, so these are the colours a browser would paint.
 */
describe('the temperature chart', () => {
  const screensWithAChart: [string, () => JSX.Element][] = [
    [
      'the history detail',
      () => <SmokeSection smokeProfile={smokeProfile()} temps={[]} timeline={null} />,
    ],
    ['the smoke step', () => liveSmokeStep()],
  ];

  describe.each(screensWithAChart)('on %s', (_screen, ui) => {
    it('is drawn on the panel of the scheme in effect', () => {
      const { container } = renderUnder('dark', ui());

      expect(chartPanel(container)).toBe(carbonDark.chart.panel);
    });

    it('is drawn on the light one when the light scheme is in effect', () => {
      const { container } = renderUnder('light', ui());

      expect(chartPanel(container)).toBe(carbonLight.chart.panel);
    });

    it('draws each reading’s line in that scheme’s colour for its probe', () => {
      const { container } = renderUnder('dark', ui());

      expect(seriesStrokes(container)).toEqual([
        carbonDark.chart.chamber,
        carbonDark.chart.probe1,
        carbonDark.chart.probe2,
        carbonDark.chart.probe3,
      ]);
    });

    it('rules its frame and writes its labels in that scheme’s colours', () => {
      const { container } = renderUnder('dark', ui());

      expect(container.querySelector('line[data-grid]')).toHaveAttribute(
        'stroke',
        carbonDark.chart.grid
      );
      expect(container.querySelector('text[data-temp-label]')).toHaveAttribute(
        'fill',
        carbonDark.chart.label
      );
    });
  });

  /**
   * The scheme can change while a cook is being watched — somebody chooses dark
   * on another client, or the phone crosses into the evening. The chart is
   * handed the new colours and repaints; it is not rebuilt, because rebuilding
   * it would throw away the cook it has drawn and the reading under the finger.
   */
  it('follows a change of scheme without being rebuilt', () => {
    const Repainter = (): JSX.Element => {
      const { setMode } = useColorScheme();
      return (
        <button data-testid="go-dark" onClick={() => setMode('dark')}>
          dark
        </button>
      );
    };

    const { container } = renderUnder(
      'light',
      <>
        <Repainter />
        <SmokeSection smokeProfile={smokeProfile()} temps={[]} timeline={null} />
      </>
    );
    const plot = container.querySelector('svg');
    expect(seriesStrokes(container)[0]).toBe(carbonLight.chart.chamber);

    fireEvent.click(screen.getByTestId('go-dark'));

    expect(seriesStrokes(container)[0]).toBe(carbonDark.chart.chamber);
    expect(chartPanel(container)).toBe(carbonDark.chart.panel);
    expect(container.querySelector('svg')).toBe(plot);
  });
});

/**
 * The live step is the one an operator reads mid-cook, in the dark, from across
 * a garage: four temperatures, each in the colour of the line the chart under
 * them draws for that reading. The row and the line are one pairing — matching a
 * reading to its curve at a glance is the whole navigation between the two — so
 * these assertions read the colour off the rendered chart rather than naming a
 * hex, and the row and the line cannot drift apart again. The colours have to
 * belong to the scheme in effect besides: the light set is dark ink, and on the
 * dark page background two of the four readings were all but invisible.
 */
describe('the smoke step', () => {
  const channels: [string, keyof PaletteTokens['chart']][] = [
    ['chamber', 'chamber'],
    ['probe1', 'probe1'],
    ['probe2', 'probe2'],
    ['probe3', 'probe3'],
  ];

  /** Every part of a row that carries its reading's colour: the dot, the name,
      the number. */
  const expectRowPainted = (channel: string, colour: string): void => {
    expect(screen.getByTestId(`smoke-${channel}-dot`)).toHaveStyle({ backgroundColor: colour });
    expect(screen.getByTestId(`smoke-${channel}-name-input`)).toHaveStyle({ color: colour });
    expect(screen.getByTestId(`smoke-${channel}-temp`)).toHaveStyle({ color: colour });
  };

  it.each(channels)(
    'reads the %s row in the very colour the dark chart draws its line',
    (channel, probe) => {
      const { container } = renderUnder('dark', liveSmokeStep());

      expectRowPainted(channel, strokeOf(container, probe));
      expect(strokeOf(container, probe)).toBe(carbonDark.chart[probe]);
    }
  );

  it.each(channels)(
    'reads the %s row in the very colour the light chart draws its line',
    (channel, probe) => {
      const { container } = renderUnder('light', liveSmokeStep());

      expectRowPainted(channel, strokeOf(container, probe));
      expect(strokeOf(container, probe)).toBe(carbonLight.chart[probe]);
    }
  );

  /**
   * The scheme can change under a cook that is being watched, and the rows have
   * to follow their lines across it — the pairing is only worth anything while
   * both halves are reading the same palette.
   */
  it('repaints its rows with its lines when the scheme changes, without a remount', () => {
    const Repainter = (): JSX.Element => {
      const { setMode } = useColorScheme();
      return (
        <button data-testid="go-dark" onClick={() => setMode('dark')}>
          dark
        </button>
      );
    };

    const { container } = renderUnder(
      'light',
      <>
        <Repainter />
        {liveSmokeStep()}
      </>
    );
    const reading = screen.getByTestId('smoke-chamber-temp');
    expectRowPainted('chamber', carbonLight.chart.chamber);

    fireEvent.click(screen.getByTestId('go-dark'));

    expect(strokeOf(container, 'chamber')).toBe(carbonDark.chart.chamber);
    expectRowPainted('chamber', carbonDark.chart.chamber);
    expect(screen.getByTestId('smoke-chamber-temp')).toBe(reading);
  });

  it('paints its start control the accent of the scheme in effect', () => {
    renderUnder('dark', liveSmokeStep());

    expect(screen.getByTestId('smoke-start-button')).toHaveStyle({
      backgroundColor: carbonDark.accent,
    });
  });

  it.each([['smoke-temps-card'], ['smoke-chart-card'], ['smoke-details-card']])(
    'lays %s on the dark scheme’s card surface',
    testId => {
      renderUnder('dark', liveSmokeStep());

      expect(screen.getByTestId(testId)).toHaveStyle({ backgroundColor: carbonDark.surface });
    }
  );

  it.each([['smoke-temps-card'], ['smoke-chart-card'], ['smoke-details-card']])(
    'lays %s on the light scheme’s card surface',
    testId => {
      renderUnder('light', liveSmokeStep());

      expect(screen.getByTestId(testId)).toHaveStyle({ backgroundColor: carbonLight.surface });
    }
  );
});

/** The live step over the session module's fakes: no socket, no HTTP. */
const liveSmokeStep = (): JSX.Element => (
  <SmokeSessionProvider
    config={{
      role: 'monitor',
      socket: new FakeCloudSocket(),
      api: new FakeSessionApi(),
      clock: new SteppingClock(),
    }}
  >
    <SmokeStepView nextButton={<button data-testid="smoke-next-button">Next</button>} />
  </SmokeSessionProvider>
);

describe('the post-smoke step', () => {
  it('labels its fields in the secondary text colour of the scheme in effect', async () => {
    renderUnder('dark', <PostSmokeStep nextButton={<button>Finish</button>} />);

    // The field's label and the notch its outline leaves for it carry the same
    // words; the label is the one that is painted. Matched loosely because the
    // label states the format the field is masked to ("Rest Time (HH:MM)").
    expect((await screen.findAllByText(/^Rest Time/))[0]).toHaveStyle({
      color: carbonDark.textSecondary,
    });
  });

  it('labels them in the light scheme’s secondary text colour too', async () => {
    renderUnder('light', <PostSmokeStep nextButton={<button>Finish</button>} />);

    expect((await screen.findAllByText(/^Rest Time/))[0]).toHaveStyle({
      color: carbonLight.textSecondary,
    });
  });

  it('draws the control that adds a step in the accent of the scheme in effect', async () => {
    renderUnder('dark', <PostSmokeStep nextButton={<button>Finish</button>} />);

    expect(await screen.findByTestId('postsmoke-step-add-button')).toHaveStyle({
      color: carbonDark.accent,
    });
  });
});

describe('the smoke wizard', () => {
  it('paints its primary action the dark accent when the dark scheme is in effect', async () => {
    renderUnder('dark', <Smoke />);

    expect(await screen.findByTestId('smoke-next-button')).toHaveStyle({
      backgroundColor: carbonDark.accent,
    });
  });

  it('paints it the light accent when the light scheme is in effect', async () => {
    renderUnder('light', <Smoke />);

    expect(await screen.findByTestId('smoke-next-button')).toHaveStyle({
      backgroundColor: carbonLight.accent,
    });
  });

  /**
   * The step control replaced the stepper, and with it what marks the step the
   * user is on: the segment is lifted onto the card surface and reads in the
   * accent, while the steps either side of it stay in the track in supporting
   * ink. Both halves are asserted, because a control that painted every segment
   * the accent would mark nothing.
   */
  it('lifts the step the user is on onto the surface and accent of the scheme in effect', async () => {
    renderUnder('dark', <Smoke />);

    expect(await screen.findByRole('tab', { name: 'Pre-Smoke' })).toHaveStyle({
      backgroundColor: carbonDark.surface,
      color: carbonDark.accent,
    });
    expect(screen.getByRole('tab', { name: 'Post-Smoke' })).toHaveStyle({
      color: carbonDark.textSecondary,
    });
  });
});

/**
 * A field takes the fill the design derives from the palette — the alternate
 * surface in the dark scheme, the page tone in the light one — and is separated
 * from whatever is behind it by the design's 1.5px input hairline. A field left
 * in Material-UI's transparent control took the card's colour instead, leaving
 * the dark scheme's inputs invisible (#517). Both halves come from the shared
 * theme, so the assertions here are that every screen's fields actually take
 * them, on a card and on the bare page alike.
 */
describe('the form fields', () => {
  /** The filled part of a control, given anything inside it. */
  const fill = (element: HTMLElement): HTMLElement =>
    (element.closest('.MuiInputBase-root') as HTMLElement) ?? element;

  /** The element the hairline is on: an outlined control's fieldset, else the root. */
  const outline = (element: HTMLElement): HTMLElement => {
    const root = fill(element);
    return (root.querySelector('.MuiOutlinedInput-notchedOutline') as HTMLElement) ?? root;
  };

  it('fills the pre-smoke fields with the alternate surface in the dark scheme', async () => {
    renderUnder('dark', <Smoke />);

    expect(fill(await screen.findByTestId('presmoke-name-input'))).toHaveStyle({
      backgroundColor: carbonDark.surfaceAlt,
    });
    expect(fill(screen.getByTestId('presmoke-meat-type-input'))).toHaveStyle({
      backgroundColor: carbonDark.surfaceAlt,
    });
  });

  it('fills them with the page tone in the light scheme, not the card colour', async () => {
    renderUnder('light', <Smoke />);

    const name = fill(await screen.findByTestId('presmoke-name-input'));
    expect(name).toHaveStyle({ backgroundColor: carbonLight.background });
    expect(name).not.toHaveStyle({ backgroundColor: carbonLight.surface });
  });

  /**
   * The pre-smoke form has no card behind it, so in the light scheme the field
   * and the page it sits on are the same tone: the hairline is the whole of
   * what makes the field visible.
   */
  it('draws the design’s hairline around a pre-smoke field on the bare page', async () => {
    renderUnder('light', <Smoke />);

    expect(outline(await screen.findByTestId('presmoke-name-input'))).toHaveStyle({
      borderColor: carbonLight.inputBorder,
      borderWidth: '1.5px',
    });
  });

  it('fills the history search field the same way, not in the card colour', async () => {
    renderUnder('dark', <History />);

    const search = fill(await screen.findByRole('searchbox', { name: 'Search smoke history' }));
    expect(search).toHaveStyle({ backgroundColor: carbonDark.surfaceAlt });
    expect(search).not.toHaveStyle({ backgroundColor: carbonDark.surface });
  });

  /**
   * The design's own history screen puts a page-toned search field on a
   * page-toned sticky header and reads it by its hairline alone, so that is
   * what is asserted: the fill matches the header, and the border is there.
   */
  it('reads the light-scheme history search field by its hairline on the page tone', async () => {
    renderUnder('light', <History />);

    const field = await screen.findByRole('searchbox', { name: 'Search smoke history' });
    expect(fill(field)).toHaveStyle({ backgroundColor: carbonLight.background });
    expect(outline(field)).toHaveStyle({
      borderColor: carbonLight.inputBorder,
      borderWidth: '1.5px',
    });
  });
});

/**
 * The bar is its own surface in the design — darker than a card in the dark
 * scheme, so it reads as the edge of the app rather than as another panel.
 */
describe('the bottom navigation', () => {
  it('is painted the dark navigation surface when the dark scheme is in effect', () => {
    renderUnder('dark', <BottomBar {...navigationHandlers()} />);

    expect(screen.getByTestId('bottom-navigation')).toHaveStyle({
      backgroundColor: carbonDark.navigation,
    });
  });

  it('is painted the light navigation surface when the light scheme is in effect', () => {
    renderUnder('light', <BottomBar {...navigationHandlers()} />);

    expect(screen.getByTestId('bottom-navigation')).toHaveStyle({
      backgroundColor: carbonLight.navigation,
    });
  });

  /**
   * The accent is not one colour reused across the schemes: the light one is not
   * legible against the dark navigation surface, so the destination the user is
   * on has to be marked in the dark accent.
   */
  it('marks the destination in effect with the accent of the scheme in effect', () => {
    renderUnder('dark', <BottomBar {...navigationHandlers()} />);

    expect(screen.getByTestId('nav-smoke')).toHaveStyle({ color: carbonDark.accent });
  });

  /** The mock's four destinations, all of them now built. */
  it('offers the four destinations the design draws, and no fifth', () => {
    renderUnder('light', <BottomBar {...navigationHandlers()} />);

    expect(screen.getAllByRole('button').map(action => action.textContent)).toEqual([
      'Smoke',
      'History',
      'Stats',
      'Settings',
    ]);
  });
});

const navigationHandlers = () => ({
  currentScreen: Screens.HOME,
  smokeOnClick: jest.fn(),
  historyOnClick: jest.fn(),
  statsOnClick: jest.fn(),
  settingsOnClick: jest.fn(),
});

function preSmoke(): PreSmoke {
  return {
    name: 'Brisket',
    meatType: 'Beef',
    weight: { weight: 12, unit: WeightUnits.LB },
    steps: ['Trim'],
    notes: 'Keep the fat cap on',
  };
}

function smokeProfile(): SmokeProfile {
  return {
    chamberName: 'Chamber',
    probe1Name: 'Probe 1',
    probe2Name: 'Probe 2',
    probe3Name: 'Probe 3',
    woodType: 'Hickory',
    notes: 'Steady 225',
  };
}

function postSmoke(): PostSmoke {
  return { restTime: '01:00', steps: ['Rest'], notes: 'Sliced against the grain' };
}

function ratings(): rating {
  return { smokeFlavor: 5, seasoning: 5, tenderness: 5, overallTaste: 5, notes: '' };
}
