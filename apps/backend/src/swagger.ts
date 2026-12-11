import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Where the API documentation is served, without a leading slash — the form
 * `SwaggerModule.setup` takes. The document itself lands at `<path>-json`.
 *
 * A named constant rather than a literal inside `bootstrap`, because the path
 * is a published surface and `main.ts` is the one file no test reaches: it
 * runs `bootstrap()` on import, so a spec cannot load it without starting a
 * server, and it is excluded from coverage for that reason. Pulling the
 * documentation wiring out here puts it where `swagger.spec.ts` can ask the
 * running application for it over HTTP — the question that would have caught
 * the `ERR_MODULE_NOT_FOUND` of issue #807 before the hermetic stack did.
 */
export const SWAGGER_PATH = 'api';

/** Mount the OpenAPI document and its UI on an application being bootstrapped. */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('SmartSmokerAPI')
    .setDescription('API for smart smoker v2')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup(
    SWAGGER_PATH,
    app,
    SwaggerModule.createDocument(app, config),
  );
}
