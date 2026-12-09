import { MiddlewareConsumer, Type } from '@nestjs/common';
import { RouteInfo } from '@nestjs/common/interfaces';
import { match, pathToRegexp } from 'path-to-regexp';
import { AppModule } from './app.module';

/**
 * The paths this app's middleware is bound to, against the router that has to
 * accept them.
 *
 * Express 5 — which arrives with `@nestjs/platform-express` 11 — made its path
 * matching strict: a bare `*` is no longer a wildcard but an unnamed parameter,
 * and registering one throws `Missing parameter name` as the route is added.
 * NestJS 11 ships a compatibility layer that rewrites the Express 4 forms
 * before they reach the router, so the app still boots on the old spelling and
 * nothing in a unit test or a smoke test notices. That layer is explicitly a
 * migration aid: it logs a deprecation, and the migration guide says not to
 * lean on it. So the paths are put to the matcher itself.
 *
 * `path-to-regexp` 8 is that matcher — both Express 5 and `@nestjs/core` parse
 * every path they are handed with it — and it is asked directly rather than
 * through an Express instance because this workspace holds two Expresses: a 4
 * hoisted for the frontend's and the smoker's webpack dev servers, and the 5
 * nested under the platform adapter. Which of the two a spec resolves is a fact
 * about the installer, not about these routes.
 *
 * `configure` is the boundary, not the middleware classes: what each one does
 * belongs to `logger.middleware.spec.ts` and `stale-cook.middleware.spec.ts`,
 * and what is asserted here is only *where* they are bound.
 */

/** A route as `forRoutes` and `exclude` accept it. */
type Route = string | Type<unknown> | RouteInfo;

/**
 * Every path `AppModule.configure` binds middleware to, split the way the
 * consumer took them: the ones routed to and the ones kept out.
 *
 * A controller class handed to `forRoutes` names no path of its own — Nest
 * reads its prefix off the decorator — so there is nothing to check about one
 * and they are dropped.
 */
const configuredRoutes = (): { included: string[]; excluded: string[] } => {
  const included: string[] = [];
  const excluded: string[] = [];
  const record = (into: string[], routes: Route[]): void => {
    routes.forEach((route) => {
      if (typeof route === 'string') {
        into.push(route);
      } else if (typeof route === 'object') {
        into.push(route.path);
      }
    });
  };
  const consumer = {
    apply: () => consumer,
    exclude: (...routes: Route[]) => {
      record(excluded, routes);
      return consumer;
    },
    forRoutes: (...routes: Route[]) => {
      record(included, routes);
      return consumer;
    },
  };
  new AppModule().configure(consumer as unknown as MiddlewareConsumer);
  return { included, excluded };
};

/** Every configured path, included or excluded. */
const configuredPaths = (): string[] => {
  const { included, excluded } = configuredRoutes();
  return [...included, ...excluded];
};

/**
 * A configured path as the router receives it. Nest mounts middleware paths
 * under a leading slash, and that slash changes what the matcher accepts: `*splat`
 * on its own matches `/`, `/*splat` does not.
 */
const asMounted = (path: string): string => `/${path.replace(/^\//, '')}`;

describe("the backend's middleware paths", () => {
  it('are all paths Express 5 matches without rewriting them', () => {
    const paths = configuredPaths();
    expect(paths.length).toBeGreaterThan(0);

    const rejected = paths.filter((path) => {
      try {
        pathToRegexp(path);
        return false;
      } catch {
        return true;
      }
    });

    expect(rejected).toEqual([]);
  });

  /**
   * The catch-all the request logger is bound to still matches the set of URLs
   * Express 4's bare `*` matched, the root included — asked of the matcher by
   * handing it URLs, not by reading the literal back.
   *
   * Wildcards are counted across both halves of the configuration, not just
   * the routed one: a wildcard added to `exclude` would otherwise never reach
   * the URL probe below, and an exclusion that quietly matches everything is
   * the way to turn the request log off without touching a single assertion.
   */
  it('logs every request, including one to the root', () => {
    const { included, excluded } = configuredRoutes();
    const wildcards = [...included, ...excluded].filter((path) =>
      path.includes('*'),
    );
    expect(wildcards).toHaveLength(1);
    expect(included).toContain(wildcards[0]);

    const matches = match(asMounted(wildcards[0]));

    ['/', '/api', '/api/health', '/api/timeline/current', '/a/b/c'].forEach(
      (url) => {
        expect(matches(url)).toBeTruthy();
      },
    );
  });

  /**
   * Why the catch-all is braced. Mounted, `/*splat` misses the root — the one
   * request Express 4's `*` matched that the unbraced Express 5 spelling drops.
   */
  it('needs the braces to keep the root', () => {
    expect(match('/*splat')('/')).toBeFalsy();
    expect(match('/{*splat}')('/')).toBeTruthy();
  });
});
