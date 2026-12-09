import { MiddlewareConsumer, Type } from '@nestjs/common';
import { RouteInfo } from '@nestjs/common/interfaces';
import { pathToRegexp } from 'path-to-regexp';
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
 * Every path `AppModule.configure` binds middleware to, included or excluded.
 *
 * A controller class handed to `forRoutes` names no path of its own — Nest
 * reads its prefix off the decorator — so there is nothing to check about one
 * and they are dropped.
 */
const configuredPaths = (): string[] => {
  const paths: string[] = [];
  const record = (routes: Route[]): void => {
    routes.forEach((route) => {
      if (typeof route === 'string') {
        paths.push(route);
      } else if (typeof route === 'object') {
        paths.push(route.path);
      }
    });
  };
  const consumer = {
    apply: () => consumer,
    exclude: (...routes: Route[]) => {
      record(routes);
      return consumer;
    },
    forRoutes: (...routes: Route[]) => {
      record(routes);
      return consumer;
    },
  };
  new AppModule().configure(consumer as unknown as MiddlewareConsumer);
  return paths;
};

describe("the device service's middleware paths", () => {
  it('are all paths Express 5 matches without rewriting them', () => {
    const rejected = configuredPaths().filter((path) => {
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
   * The catch-all the request logger is bound to still matches the bare paths
   * it used to. `*splat` on its own does not match `/`, so the braced form is
   * the one that keeps a request to the root logged, as Express 4 did.
   */
  it('logs every request, including one to the root', () => {
    expect(configuredPaths()).toContain('{*splat}');
  });

  /** The noisy wifi route is still the one kept out of the log. */
  it('still excludes the wifi connection route from the log', () => {
    expect(configuredPaths()).toContain('api/wifiManager/connection');
  });
});
