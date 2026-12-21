import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppConfigService } from './config/config.module.js';
import { serveWebFiles } from './web/web-files.js';

export const API_PREFIX = 'api/v1';

/** Settings shared by `main.ts` and the integration tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  (
    app.getHttpAdapter().getInstance() as { disable(setting: string): void }
  ).disable('x-powered-by');

  const config = app.get(AppConfigService);
  const origins = config.get('WEB_ORIGINS');
  if (origins.length > 0) {
    app.enableCors({ origin: origins, credentials: true, maxAge: 600 });
  }
  const webDir = config.get('WEB_DIST_DIR');
  if (webDir) serveWebFiles(app as NestExpressApplication, webDir);

  if (config.get('NODE_ENV') === 'development') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('TrueSee API')
        .setVersion('0.1.0')
        .addServer(`/${API_PREFIX}`)
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}
