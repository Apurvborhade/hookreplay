import { createApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/appConfig.js';

export const TEST_SECRET = 'test-secret-that-is-at-least-32-chars';

// A new app per call also means fresh rate-limit counters.
export function createTestApp(overrides: Partial<AppConfig> = {}) {
  return createApp({ jwtSecret: TEST_SECRET, secureCookies: false, trustProxy: 0, ...overrides });
}
