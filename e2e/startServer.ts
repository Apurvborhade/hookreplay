// Runs the production build with an empty in-memory database.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { PORT } from './playwright.config.js';

const mongod = await MongoMemoryServer.create();
const server = spawn('node', ['dist/server.js'], {
  cwd: fileURLToPath(new URL('../server', import.meta.url)),
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(PORT),
    MONGODB_URI: mongod.getUri('e2e'),
    JWT_SECRET: randomBytes(32).toString('hex'),
    PUBLIC_URL: `http://localhost:${PORT}`,
    ALLOW_PRIVATE_TARGETS: 'true', // the demo shop runs on this computer
    TRUST_PROXY: '0',
  },
});
server.once('exit', async (code) => {
  await mongod.stop();
  process.exit(code ?? 1);
});
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => server.kill());
