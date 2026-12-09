import { MiddlewareConsumer, Type } from '@nestjs/common';
import { RouteInfo } from '@nestjs/common/interfaces';
import { pathToRegexp } from 'path-to-regexp';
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

describe("the backend's middleware paths", () => {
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
});
