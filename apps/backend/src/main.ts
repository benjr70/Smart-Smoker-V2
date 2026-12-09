import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { resolveCorsOrigins } from './cors-origins';
import { setupSwagger } from './swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  // Validation boundary at the framework edge: reject unknown/extra fields and
  // validate/coerce request bodies against class-validator DTO decorators.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // See `swagger.ts` for why the wiring lives there and not here.
  setupSwagger(app);
  app.enableCors({
    // Deployed origins plus any CORS_EXTRA_ORIGINS (hermetic per-PR stacks
    // publish their UIs on remapped ports). See cors-origins.ts.
    origin: resolveCorsOrigins(),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    preflightContinue: false,
    optionsSuccessStatus: 200,
  });
  await app.listen(3001);
}
bootstrap();
