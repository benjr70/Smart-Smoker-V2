/**
 * Unit tests for the health preflight (issue #321, behavior 3).
 *
 * The suite's global setup preflights every service before any spec runs. When
 * a deployed target (e.g. an unreachable virtual-smoker box over the tailnet) is
 * down, the run must fail as a *connectivity* problem that names the offending
 * services — never as a misleading in-spec assertion. These tests pin that
 * contract with an injected fetch, so no network or compose stack is needed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { defaultHealthTargets, waitForHealthy, type HealthTarget } from './wait-for-healthy.ts';

const silent = () => {};

describe('defaultHealthTargets', () => {
  /**
   * The list itself, because it is the whole preflight: a probe silently
   * dropped from it takes its gate with it and every spec downstream starts
   * racing the service it was meant to wait for. Each app's readiness probe is
   * named here as well as its liveness one — readiness is the endpoint that
   * writes its own response through `@Res()` and reflects a dependency in the
   * status code, so it is the one a platform bump breaks while `/api/health`
   * still answers.
   */
  it('probes liveness and readiness on both Nest apps and the root of both web apps', () => {
    const env = {
      E2E_BACKEND_URL: 'http://box:3001',
      E2E_DEVICE_URL: 'http://box:3003',
      E2E_FRONTEND_URL: 'http://box:3000',
      E2E_SMOKER_URL: 'http://box:8080',
    } as NodeJS.ProcessEnv;

    const byName = new Map(defaultHealthTargets(env).map(t => [t.name, t.url]));

    assert.deepEqual(
      [...byName.entries()].sort(),
      [
        ['backend', 'http://box:3001/api/health'],
        ['backend-ready', 'http://box:3001/api/ready'],
        ['device-service', 'http://box:3003/api/health'],
        ['device-service-ready', 'http://box:3003/api/ready'],
        ['frontend', 'http://box:3000/'],
        ['smoker', 'http://box:8080/'],
      ].sort()
    );
  });

  /** Strictly 200: no target widens the accepted statuses. */
  it('accepts no status but 200', () => {
    for (const target of defaultHealthTargets({} as NodeJS.ProcessEnv)) {
      assert.equal(target.expect, undefined, `${target.name} widened its accepted statuses`);
    }
  });
});

describe('waitForHealthy connectivity classification', () => {
  it('resolves once every target answers healthy', async () => {
    const targets: HealthTarget[] = [
      { name: 'backend', url: 'http://box/api/health' },
      { name: 'smoker', url: 'http://box:8080/' },
    ];
    const fetchImpl = (async () => ({ status: 200 })) as unknown as typeof fetch;

    await assert.doesNotReject(waitForHealthy(targets, { fetchImpl, intervalMs: 1, log: silent }));
  });

  it('throws a connectivity-classified error naming the unreachable services', async () => {
    const targets: HealthTarget[] = [
      { name: 'smoker', url: 'http://virtual-smoker:8080/' },
      { name: 'device-service', url: 'http://virtual-smoker:3003/api/health' },
    ];
    // Box is off the tailnet: every probe rejects.
    const fetchImpl = (async () => {
      throw new Error('ENOTFOUND');
    }) as unknown as typeof fetch;

    await assert.rejects(
      waitForHealthy(targets, { fetchImpl, timeoutMs: 5, intervalMs: 1, log: silent }),
      (err: Error) => {
        // Classified as a connectivity/reachability failure, distinct from a
        // Playwright expect() assertion.
        assert.match(err.message, /connectivity|unreachable|reach/i);
        // Names the specific services so the workflow log points at the box.
        assert.match(err.message, /smoker/);
        assert.match(err.message, /device-service/);
        return true;
      }
    );
  });
});
