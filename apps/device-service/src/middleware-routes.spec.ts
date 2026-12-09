import { MiddlewareConsumer, Type } from '@nestjs/common';
import { RouteInfo } from '@nestjs/common/interfaces';
import { match, pathToRegexp } from 'path-to-regexp';
import { AppModule } from './app.module';

/**
 * The paths this service's middleware is bound to, against the matcher that
 * has to accept them.
 *
 * Express 5 — which arrives with `@nestjs/platform-express` 11 — made its path
 * matching strict: a bare `*` is no longer a wildcard but an unnamed parameter,
 * and `path-to-regexp` throws `Missing parameter name` on one. NestJS 11
 * rewrites the Express 4 spellings before they reach the router, so the service
 * still boots on the old one and nothing notices; that rewrite is a migration
 * aid the guide says not to lean on. The backend holds the same assertion for
 * the same reason — see `apps/backend/src/middleware-routes.spec.ts`, which
 * explains why the matcher is asked directly instead of through an Express.
 *
 * The exclusion matters as much as the catch-all here: the wifi connection
 * route is kept out of the request log on purpose, and an excluded path Express
 * cannot parse excludes nothing.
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

describe("the device service's middleware paths", () => {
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

    ['/', '/api', '/api/health', '/api/wifiManager/scan', '/a/b/c'].forEach(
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

  /**
   * The noisy wifi route is still the one kept out of the log, and the path it
   * is excluded by still matches that URL and only it.
   */
  it('still excludes the wifi connection route from the log', () => {
    const { excluded } = configuredRoutes();
    expect(excluded).toHaveLength(1);

    const matches = match(asMounted(excluded[0]));

    expect(matches('/api/wifiManager/connection')).toBeTruthy();
    expect(matches('/api/wifiManager/scan')).toBeFalsy();
    expect(matches('/api/health')).toBeFalsy();
  });
});
