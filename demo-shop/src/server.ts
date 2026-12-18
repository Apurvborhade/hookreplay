import { createShop } from './shop.js';

const DEFAULT_PORT = 4000;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const port = Number(process.env.DEMO_PORT || DEFAULT_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  fail('DEMO_PORT must be a port number between 1 and 65535.');
}

const hookUrl = process.env.DEMO_HOOK_URL?.trim() || null;
if (hookUrl && !/^https?:\/\//.test(hookUrl)) {
  fail('DEMO_HOOK_URL must be a full URL starting with http:// or https://.');
}

// Without a host, macOS lets this start on a port another program already uses over IPv4, and
// localhost could then open either one. With 0.0.0.0 it stops with EADDRINUSE instead.
const server = createShop({ hookUrl }).listen(port, '0.0.0.0');
server.on('listening', () => {
  console.log(`Demo shop:   http://localhost:${port}`);
  console.log(`Forward URL: http://localhost:${port}/webhook`);
  if (!hookUrl) console.log('Pay is off until DEMO_HOOK_URL is set in .env.');
});
server.on('error', (err: NodeJS.ErrnoException) => {
  fail(
    err.code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Set DEMO_PORT in .env to another port.`
      : `The shop could not start: ${err.message}`,
  );
});
