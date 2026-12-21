import { extname, join, resolve, sep } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

const SERVER_PATHS = /^\/(api|socket\.io)(\/|$)/;

function setPageHeaders(response: Response): void {
  response.setHeader('Cache-Control', 'no-cache');
  response.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  response.setHeader('X-Content-Type-Options', 'nosniff');
}

/** Serves the exported web app; its routes all start from index.html. */
export function serveWebFiles(app: NestExpressApplication, dir: string): void {
  const root = resolve(dir);
  const hashed = join(root, '_expo', 'static') + sep;
  app.useStaticAssets(root, {
    index: false,
    setHeaders: (response: Response, path: string) => {
      response.setHeader('X-Content-Type-Options', 'nosniff');
      if (path.startsWith(hashed)) {
        response.setHeader(
          'Cache-Control',
          'public, max-age=31536000, immutable',
        );
      }
    },
  });
  app.use((request: Request, response: Response, next: NextFunction) => {
    const isPage =
      // The web app asks for HEAD / to see whether it is online.
      ['GET', 'HEAD'].includes(request.method) &&
      !SERVER_PATHS.test(request.path) &&
      !extname(request.path);
    if (!isPage) return next();
    setPageHeaders(response);
    response.sendFile('index.html', { root, cacheControl: false }, (error) => {
      if (error) next(error);
    });
  });
}
