import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { SerialService } from '../serial/serial.serivce';
import { HealthController } from './health.controller';

/**
 * The two probes every deployment of this service is judged by, over real
 * HTTP.
 *
 * `health.controller.spec.ts` beside this file asks the controller object and
 * hands it a mocked `res`, which proves what the handler decides and nothing
 * about what reaches the wire. The probes are read by Docker health checks and
 * by the hermetic stack, and `ready` writes its own response through
 * `@Res()` — the one path in this service where Express's response object is
 * used directly, and so the one place an Express major would land. Express 5
 * came in with `@nestjs/platform-express` 11, so the status code and the body
 * are asked for the way a health check asks. The backend holds the same pair
 * for the same reason.
 */
describe('the health probes', () => {
  let app: INestApplication;
  const originalEnv = process.env.NODE_ENV;

  /** The service over a serial port in the given state. */
  const boot = async (port: { isOpen: boolean } | null): Promise<void> => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: SerialService, useValue: { port } }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  };

  afterEach(async () => {
    process.env.NODE_ENV = originalEnv;
    await app?.close();
  });

  describe('GET /api/health', () => {
    it('answers 200 while the process is up', async () => {
      process.env.NODE_ENV = 'prod';
      await boot({ isOpen: true });

      const response = await request(app.getHttpServer()).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(
        expect.objectContaining({ status: 'ok', environment: 'prod' }),
      );
    });

    /** Liveness, not readiness: an unplugged smoker is not a dead process. */
    it('still answers 200 with no serial port open', async () => {
      process.env.NODE_ENV = 'prod';
      await boot(null);

      const response = await request(app.getHttpServer()).get('/api/health');

      expect(response.status).toBe(200);
    });
  });

  describe('GET /api/ready', () => {
    it('answers 200 once the serial port is open', async () => {
      process.env.NODE_ENV = 'prod';
      await boot({ isOpen: true });

      const response = await request(app.getHttpServer()).get('/api/ready');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(
        expect.objectContaining({ status: 'ready', checks: { serial: 'up' } }),
      );
    });

    /**
     * 503 and not 200: this is the code an orchestrator holds traffic back on,
     * and it is written onto Express's own response rather than returned, so
     * it is the assertion most exposed to the platform change.
     */
    it('answers 503 while no serial port is open', async () => {
      process.env.NODE_ENV = 'prod';
      await boot(null);

      const response = await request(app.getHttpServer()).get('/api/ready');

      expect(response.status).toBe(503);
      expect(response.body).toEqual(
        expect.objectContaining({
          status: 'not_ready',
          checks: { serial: 'down' },
        }),
      );
    });

    /**
     * The emulator the hermetic stack runs has no serial port at all and is
     * still ready — this is the answer the e2e journey suite waits on before
     * it starts a cook.
     */
    it('answers 200 in the emulator, which has no port', async () => {
      process.env.NODE_ENV = 'local';
      await boot(null);

      const response = await request(app.getHttpServer()).get('/api/ready');

      expect(response.status).toBe(200);
      expect(response.body.checks).toEqual({ serial: 'emulator' });
    });
  });
});
