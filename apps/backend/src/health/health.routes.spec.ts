import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { HealthController } from './health.controller';

/**
 * The two probes every deployment of this backend is judged by, over real
 * HTTP.
 *
 * `health.controller.spec.ts` beside this file asks the controller object and
 * hands it a mocked `res`, which proves what the handler decides and nothing
 * about what reaches the wire. The probes are read by Docker health checks and
 * by the hermetic stack, and `ready` writes its own response through
 * `@Res()` — the one path in this application where Express's response object
 * is used directly, and so the one place an Express major would land. Express
 * 5 came in with `@nestjs/platform-express` 11, so the status code and the
 * body are asked for the way a health check asks.
 */
describe('the health probes', () => {
  let app: INestApplication;

  /** The app over a connection in the given Mongoose `readyState`. */
  const boot = async (readyState: number): Promise<void> => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: getConnectionToken(),
          useValue: { readyState, name: 'smartsmoker' },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  };

  afterEach(async () => {
    await app?.close();
  });

  describe('GET /api/health', () => {
    it('answers 200 while the process is up', async () => {
      await boot(1);

      const response = await request(app.getHttpServer()).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(
        expect.objectContaining({
          status: 'ok',
          database: { status: 'connected', name: 'smartsmoker' },
        }),
      );
    });

    /** Liveness, not readiness: a dead database does not mean a dead process. */
    it('still answers 200 with the database down', async () => {
      await boot(0);

      const response = await request(app.getHttpServer()).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body.database.status).toBe('disconnected');
    });
  });

  describe('GET /api/ready', () => {
    it('answers 200 once the database is connected', async () => {
      await boot(1);

      const response = await request(app.getHttpServer()).get('/api/ready');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(
        expect.objectContaining({
          status: 'ready',
          checks: { database: 'up' },
        }),
      );
    });

    /**
     * 503 and not 200: this is the code an orchestrator holds traffic back on,
     * and it is written onto Express's own response rather than returned, so
     * it is the assertion most exposed to the platform change.
     */
    it('answers 503 while the database is not connected', async () => {
      await boot(0);

      const response = await request(app.getHttpServer()).get('/api/ready');

      expect(response.status).toBe(503);
      expect(response.body).toEqual(
        expect.objectContaining({
          status: 'not_ready',
          checks: { database: 'down' },
        }),
      );
    });
  });
});
