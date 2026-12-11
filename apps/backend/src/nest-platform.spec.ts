import { readFileSync } from 'fs';
import { join } from 'path';
import { minVersion, satisfies } from 'semver';

/**
 * The framework both Nest apps are installed against, as a contract.
 *
 * Issue #807: the backend built, typechecked and unit-tested green on a tree
 * whose `@nestjs/swagger` wanted a `@nestjs/core` it had not been given, and
 * the mismatch only showed as `ERR_MODULE_NOT_FOUND` when the process started
 * on the hermetic stack. `--legacy-peer-deps` — which every install in this
 * repo uses — is what let that tree exist: it downgrades an unsatisfiable peer
 * from an error to silence. So the thing that has to be asserted is the
 * resolved tree itself, and the only complete record of it is the lockfile.
 *
 * Read from the lockfile rather than from `npm ls` because the lockfile is the
 * decision npm already made: a spec that shells out to npm measures the same
 * facts far more slowly, and only when `node_modules` happens to be present.
 * One spec for both apps, not one each, because there is one lockfile for the
 * whole workspace and the contract is a property of it.
 */

/** A package as the lockfile records it. */
interface LockEntry {
  version?: string;
  resolved?: string;
  link?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  engines?: Record<string, string>;
}

const lock: { packages: Record<string, LockEntry> } = JSON.parse(
  readFileSync(join(__dirname, '..', '..', '..', 'package-lock.json'), 'utf8'),
);

/** The two Nest apps, by the path the lockfile files their manifest under. */
const NEST_APPS = ['apps/backend', 'apps/device-service'];

/**
 * The `@nestjs/*` packages that ship in lockstep with the framework: one
 * release train, one version, and a mixed set is the #807 failure itself.
 * `@nestjs/mongoose`, `@nestjs/config` and `@nestjs/swagger` are deliberately
 * not here — they version independently, and what matters about them is only
 * that their peer ranges accept the framework, which the peer spec below
 * checks for every package in the tree at once.
 */
const LOCKSTEP_PACKAGES = [
  '@nestjs/common',
  '@nestjs/core',
  '@nestjs/platform-express',
  '@nestjs/websockets',
  '@nestjs/platform-socket.io',
  '@nestjs/testing',
];

/** The framework major both apps are being held at. See issue #807. */
const FRAMEWORK_MAJOR = 11;

/**
 * The lodash below which the prototype-pollution and `_.template` injection
 * fixes (CVE-2026-4800) are absent — the reason #807 exists at all.
 */
const FIXED_LODASH = '4.18.1';

/**
 * The lockfile keys npm would try, in order, resolving `name` from `from`.
 *
 * npm resolves a dependency by walking up from the requiring package through
 * every enclosing `node_modules`, and the lockfile keys are exactly those
 * paths, so the walk is a string walk.
 */
const candidateKeys = (from: string, name: string): string[] => {
  const keys: string[] = [];
  let current = from;
  for (;;) {
    keys.push(`${current}/node_modules/${name}`);
    const enclosing = current.lastIndexOf('/node_modules/');
    if (enclosing === -1) {
      break;
    }
    current = current.slice(0, enclosing);
  }
  keys.push(`node_modules/${name}`);
  return keys;
};

/** The key a workspace link points at, or the key itself when it is real. */
const dereference = (key: string): string => {
  const entry = lock.packages[key];
  return entry?.link && entry.resolved ? entry.resolved : key;
};

/** Where `name` resolves to from `from`, or null when nothing provides it. */
const resolveFrom = (from: string, name: string): string | null => {
  const found = candidateKeys(from, name).find((key) => key in lock.packages);
  return found ? dereference(found) : null;
};

/**
 * Every package reachable from an app, as `key -> entry`.
 *
 * Dev dependencies count at the app itself and nowhere below it, which is what
 * `npm ls` reports and what an installed tree actually holds: the app's own
 * tooling is installed, a dependency's tooling is not.
 *
 * Peer edges are followed too, and have to be: a peer is a package the tree
 * really holds and `npm ls` really prints, so a walk that skipped them would
 * be strictly smaller than npm's own — 22 packages smaller for the backend,
 * 20 for the device service — and an unfixed lodash hoisted under one of them
 * would leave the assertion below green while `npm ls lodash` reported it.
 * Only edges that resolve are taken, so an unprovided optional peer is no
 * more than an absence.
 */
const reachableFrom = (app: string): Map<string, LockEntry> => {
  const found = new Map<string, LockEntry>();
  const queue: { key: string; withDev: boolean }[] = [
    { key: app, withDev: true },
  ];
  while (queue.length > 0) {
    const { key, withDev } = queue.shift();
    const entry = lock.packages[key];
    if (!entry) {
      continue;
    }
    const names = [
      ...Object.keys(entry.dependencies ?? {}),
      ...Object.keys(entry.optionalDependencies ?? {}),
      ...Object.keys(entry.peerDependencies ?? {}),
      ...(withDev ? Object.keys(entry.devDependencies ?? {}) : []),
    ];
    names.forEach((name) => {
      const resolved = resolveFrom(key, name);
      if (!resolved || found.has(resolved)) {
        return;
      }
      found.set(resolved, lock.packages[resolved]);
      queue.push({ key: resolved, withDev: false });
    });
  }
  return found;
};

/** The name a lockfile key names, with the `node_modules/` prefixes stripped. */
const nameOf = (key: string): string =>
  key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);

describe('the Nest platform both apps are installed against', () => {
  NEST_APPS.forEach((app) => {
    describe(app, () => {
      const manifest = lock.packages[app];
      const declared = {
        ...(manifest.dependencies ?? {}),
        ...(manifest.devDependencies ?? {}),
      };

      /**
       * Every framework package the app names, at the one major. Asserted on
       * the resolved tree and not on the declared range, because a range is
       * only a wish: `^8.0.0` beside a `9.1.6` is how this repo arrived at a
       * backend that would not start.
       */
      it(`installs every lockstep @nestjs package at ${FRAMEWORK_MAJOR}.x`, () => {
        const installed = LOCKSTEP_PACKAGES.filter(
          (name) => name in declared,
        ).map((name) => {
          const key = resolveFrom(app, name);
          return [name, key ? lock.packages[key].version : 'not installed'];
        });

        expect(installed).not.toEqual([]);
        expect(
          installed.filter(
            ([, version]) =>
              !satisfies(version, `${FRAMEWORK_MAJOR}.x`, {
                includePrerelease: true,
              }),
          ),
        ).toEqual([]);
      });

      /**
       * No `@nestjs/*` package anywhere under the app asks for a framework it
       * did not get. This is the #807 assertion: `@nestjs/swagger` demanding
       * `@nestjs/core ^11.0.1` while `^8.4.7` is what resolves is a tree that
       * installs, typechecks, tests green and then dies on boot.
       */
      it('satisfies every @nestjs peer range in its tree', () => {
        expect(reachableFrom(app).size).toBeGreaterThan(0);

        const unsatisfied: string[] = [];
        reachableFrom(app).forEach((entry, key) => {
          if (!nameOf(key).startsWith('@nestjs/')) {
            return;
          }
          Object.entries(entry.peerDependencies ?? {})
            .filter(([peer]) => peer.startsWith('@nestjs/'))
            .filter(([peer]) => !entry.peerDependenciesMeta?.[peer]?.optional)
            .forEach(([peer, range]) => {
              const resolved = resolveFrom(key, peer);
              const version = resolved
                ? lock.packages[resolved].version
                : undefined;
              // An absent optional-by-omission peer (`@nestjs/microservices`,
              // which this repo does not use) is not a mismatch; a present one
              // outside the range is.
              if (version && !satisfies(version, range)) {
                unsatisfied.push(
                  `${nameOf(key)}@${
                    entry.version
                  } wants ${peer} ${range}, got ${version}`,
                );
              }
            });
        });

        expect(unsatisfied).toEqual([]);
      });

      /**
       * Nothing the app can reach carries the unfixed lodash. The fixed one
       * arrives only with `@nestjs/config` 4 and `@nestjs/swagger` 11, which is
       * why those two could not be bumped without the framework underneath
       * them.
       */
      it(`reaches no lodash below ${FIXED_LODASH}`, () => {
        expect(reachableFrom(app).size).toBeGreaterThan(0);

        const stale: string[] = [];
        reachableFrom(app).forEach((entry, key) => {
          if (
            nameOf(key) === 'lodash' &&
            !satisfies(entry.version, `>=${FIXED_LODASH}`)
          ) {
            stale.push(`${key}@${entry.version}`);
          }
        });

        expect(stale).toEqual([]);
      });

      /**
       * The app admits no Node its framework refuses.
       *
       * NestJS 11 raised the floor — `@nestjs/core` to `>= 20`, the CLI that
       * builds `dist/` to `>= 20.11` — and nothing in this repo would have
       * said so: the apps declared no `engines` at all, so the floor lived
       * only inside the base images and the `setup-node` steps that happen to
       * name a version. Declared here and checked against the installed
       * packages, so the next framework bump that raises it fails a spec
       * instead of a container.
       *
       * Checked as "the lowest Node this app admits is one every installed
       * `@nestjs` package accepts" rather than by comparing floors: a range
       * like `^18.19.1 || ^20.11.1 || >=22.0.0` has a low minimum and a much
       * higher floor within the 20 line, and only satisfaction sees that.
       */
      it('declares a Node floor its framework accepts', () => {
        expect(reachableFrom(app).size).toBeGreaterThan(0);

        const floor = manifest.engines?.node;
        expect(floor).toBeDefined();

        const lowest = minVersion(floor);
        const refused: string[] = [];
        reachableFrom(app).forEach((entry, key) => {
          const required = entry.engines?.node;
          if (!nameOf(key).startsWith('@nestjs/') || !required) {
            return;
          }
          if (!satisfies(lowest, required)) {
            refused.push(
              `${nameOf(key)}@${
                entry.version
              } needs node ${required}, this app admits ${lowest.version}`,
            );
          }
        });

        expect(refused).toEqual([]);
      });
    });
  });
});
