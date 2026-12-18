import { createShop } from './shop.js';

const DEFAULT_PORT = 4000;
const DEFAULT_HOOKREPLAY_URL = 'http://localhost:5173'; // npm run dev

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const port = Number(process.env.DEMO_PORT || DEFAULT_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  fail('DEMO_PORT must be a port number between 1 and 65535.');
}

// The same setting HookReplay uses for its own address, so one .env works for both.
const publicUrl = process.env.PUBLIC_URL?.trim() || DEFAULT_HOOKREPLAY_URL;
if (!/^https?:\/\//.test(publicUrl) || !URL.canParse(publicUrl)) {
  fail('PUBLIC_URL must be the address of HookReplay, starting with http:// or https://.');
}

// Without a host, macOS lets this start on a port another program already uses over IPv4, and
// localhost could then open either one. With 0.0.0.0 it stops with EADDRINUSE instead.
const server = createShop({ hookReplayUrl: new URL(publicUrl).origin }).listen(port, '0.0.0.0');
server.on('listening', () => {
  console.log(`Demo shop:   http://localhost:${port}`);
  console.log(`Forward URL: http://localhost:${port}/webhook`);
});
server.on('error', (err: NodeJS.ErrnoException) => {
  fail(
    err.code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Set DEMO_PORT in .env to another port.`
      : `The shop could not start: ${err.message}`,
  );
});
