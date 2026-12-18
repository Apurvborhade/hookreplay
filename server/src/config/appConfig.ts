import type { Env } from './env.js';

/** What the Express app needs, passed in so the app never reads process.env itself. */
export type AppConfig = {
  jwtSecret: string;
  secureCookies: boolean;
  /** Number of proxies in front of the server; 0 trusts none. */
  trustProxy: number;
};

export function appConfigFromEnv(env: Env): AppConfig {
  return {
    jwtSecret: env.JWT_SECRET,
    secureCookies: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY,
  };
}
