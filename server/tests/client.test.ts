import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/app.js';

const clientDir = mkdtempSync(join(tmpdir(), 'hookreplay-client-'));
mkdirSync(join(clientDir, 'assets'));
writeFileSync(join(clientDir, 'index.html'), '<div id="root"></div>');
writeFileSync(join(clientDir, 'assets', 'app-1a2b.js'), 'run()');
afterAll(() => rmSync(clientDir, { recursive: true }));

const app = createTestApp({ clientDir });

describe('serving the built client', () => {
  it.each(['/', '/login', '/endpoints/123'])(
    'answers %s with the app, never cached',
    async (path) => {
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
      expect(res.text).toBe('<div id="root"></div>');
      expect(res.headers['cache-control']).toBe('no-cache');
    },
  );

  it('lets browsers keep the hashed assets', async () => {
    const res = await request(app).get('/assets/app-1a2b.js');
    expect(res.text).toBe('run()');
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it.each(['/api/nothing', '/assets/missing.js'])(
    'still answers %s with a JSON 404',
    async (path) => {
      const res = await request(app).get(path);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    },
  );

  it('is off in development, where Vite serves the pages', async () => {
    expect((await request(createTestApp()).get('/')).status).toBe(404);
  });
});
