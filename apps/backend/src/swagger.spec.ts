import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { SWAGGER_PATH, setupSwagger } from './swagger';

/**
 * The API documentation, over real HTTP.
 *
 * Issue #807 began as a Swagger failure: `@nestjs/swagger` on a `@nestjs/core`
 * it did not peer with imported a module that core no longer had, and the
 * backend died with `ERR_MODULE_NOT_FOUND` the moment it started. Nothing
 * before that point noticed — the build, the typecheck and 1100 unit tests
 * were all green on that tree — because no test had ever asked the running
 * application for its documentation.
 *
 * So one does now, and it asks over HTTP rather than inspecting the document
 * object: what the migration puts at risk is the serving, not the generating.
 * Served from a one-controller application rather than the real `AppModule`,
 * which opens a database connection on boot; what is under test is the
 * documentation endpoint, and the routes it lists are each already held by
 * their own controller spec.
 */

@Controller('api')
class ProbeController {
  @Get('probe')
  probe() {
    return { probed: true };
  }
}

describe('the API documentation', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProbeController],
    }).compile();
    app = module.createNestApplication();
    setupSwagger(app);
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  /**
   * `/api` is where this backend has always served its UI, and the path is a
   * published surface: a reader with the URL bookmarked, and the only way
   * anyone inspects this API by hand.
   */
  it('serves the Swagger UI at /api', async () => {
    const response = await request(app.getHttpServer()).get(`/${SWAGGER_PATH}`);

    expect(response.status).toBe(200);
    expect(response.text).toContain('swagger-ui');
  });

  /**
   * The UI's own assets, which `@nestjs/swagger` 11 mounts itself from the
   * `swagger-ui-dist` it bundles — the job the dropped `swagger-ui-express`
   * used to do. The page's HTML can arrive while its bundle 404s, and what a
   * browser then renders is a blank shell, so the page is not evidence on its
   * own.
   */
  it('serves the UI assets it mounts for itself', async () => {
    const bundle = await request(app.getHttpServer()).get(
      `/${SWAGGER_PATH}/swagger-ui-bundle.js`,
    );

    expect(bundle.status).toBe(200);
    expect(bundle.text).toContain('swagger-ui');
  });

  /** The document itself, under the path Swagger derives from the UI's. */
  it('serves the OpenAPI document beside it', async () => {
    const response = await request(app.getHttpServer()).get(
      `/${SWAGGER_PATH}-json`,
    );

    expect(response.status).toBe(200);
    expect(response.body.info).toEqual(
      expect.objectContaining({ title: 'SmartSmokerAPI', version: '1.0' }),
    );
  });

  /** The document describes the routes the application actually registered. */
  it('lists the routes the application serves', async () => {
    const response = await request(app.getHttpServer()).get(
      `/${SWAGGER_PATH}-json`,
    );

    expect(Object.keys(response.body.paths)).toContain('/api/probe');
  });
});
