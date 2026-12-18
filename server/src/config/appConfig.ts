import type { Env } from './env.js';

/** What the Express app needs, passed in so the app never reads process.env itself. */
export type AppConfig = {
  jwtSecret: string;
  secureCookies: boolean;
};

export function appConfigFromEnv(env: Env): AppConfig {
  return { jwtSecret: env.JWT_SECRET, secureCookies: env.NODE_ENV === 'production' };
}
