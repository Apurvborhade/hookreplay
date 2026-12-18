import { fileURLToPath } from 'node:url';
import type { Env } from './env.js';

/** What the Express app needs, passed in so the app never reads process.env itself. */
export type AppConfig = {
  jwtSecret: string;
  secureCookies: boolean;
  /** Number of proxies in front of the server; 0 trusts none. */
  trustProxy: number;
  /** Origin used to build webhook URLs, without a trailing slash. */
  publicUrl: string;
  /** Folder with the built React app, or null in development, where Vite serves it. */
  clientDir: string | null;
};

// The same path from src/config and dist/config.
const CLIENT_BUILD_DIR = fileURLToPath(new URL('../../../client/dist', import.meta.url));

export function appConfigFromEnv(env: Env): AppConfig {
  return {
    jwtSecret: env.JWT_SECRET,
    secureCookies: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY,
    publicUrl: env.PUBLIC_URL,
    clientDir: env.NODE_ENV === 'production' ? CLIENT_BUILD_DIR : null,
  };
}
