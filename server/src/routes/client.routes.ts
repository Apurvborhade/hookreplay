import { join } from 'node:path';
import express, { Router } from 'express';

const NOT_PAGES = /^\/(api|hooks|assets)(\/|$)/i;

/** Serves the built React app. Mounted after the API, so it never hides a route. */
export function createClientRouter(clientDir: string): Router {
  const router = Router();
  // Vite puts a hash of the contents in these file names, so a changed file has a new name.
  router.use(
    '/assets',
    express.static(join(clientDir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  router.use(express.static(clientDir, { index: false }));

  // React decides what to show for a path such as /endpoints/123. Unknown API routes and
  // missing files still get a 404.
  router.get('/{*path}', (req, res, next) => {
    if (NOT_PAGES.test(req.path)) return next();
    res.set('Cache-Control', 'no-cache'); // it names the current assets
    res.sendFile('index.html', { root: clientDir });
  });
  return router;
}
