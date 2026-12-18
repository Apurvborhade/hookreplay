export const DEFAULT_PORT = 3000;

// Short, so a down database gives a quick 503 instead of a hanging request.
export const DB_SERVER_SELECTION_TIMEOUT_MS = 5_000;

// Longer than TARGET_TIMEOUT_MS, so a replay being sent can finish and save its result.
export const SHUTDOWN_GRACE_MS = 15_000;

export const API_JSON_LIMIT = '100kb';

export const BCRYPT_ROUNDS = 12;
export const PASSWORD_MIN_LENGTH = 8;
// bcrypt ignores everything after 72 bytes, so longer passwords are rejected.
export const PASSWORD_MAX_BYTES = 72;
export const EMAIL_MAX_LENGTH = 254;
export const JWT_SECRET_MIN_LENGTH = 32;

export const SESSION_COOKIE_NAME = 'hookreplay_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export const LOGIN_RATE_LIMIT = { windowMs: 15 * 60 * 1000, limit: 10 };
export const REGISTER_RATE_LIMIT = { windowMs: 60 * 60 * 1000, limit: 5 };

// Per client address. Generous, because one provider may send many webhooks from one address.
export const CAPTURE_RATE_LIMIT = { windowMs: 60 * 1000, limit: 300 };
export const CAPTURE_BODY_LIMIT_BYTES = 256 * 1024;
export const EVENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Per user. Keeps an account from using the server to flood someone else's.
export const REPLAY_RATE_LIMIT = { windowMs: 60 * 1000, limit: 30 };
export const DELIVERY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const DELIVERY_LIST_LIMIT = 20;
export const RESPONSE_PREVIEW_MAX_BYTES = 4 * 1024;

export const WORKER_POLL_MS = 1_000;
export const WORKER_CONCURRENCY = 5;
export const TARGET_TIMEOUT_MS = 10_000;
// Must be longer than TARGET_TIMEOUT_MS, or a delivery could be claimed twice while sending.
export const DELIVERY_LOCK_MS = 30_000;

export const MAX_DELIVERY_ATTEMPTS = 5;
// The wait after attempts 1, 2, 3 and 4.
export const RETRY_DELAYS_MS = [5_000, 30_000, 2 * 60_000, 10 * 60_000];
// Up to 20% is added to each wait.
export const RETRY_JITTER = 0.2;

export const STREAM_HEARTBEAT_MS = 25_000;
export const STREAM_MAX_AGE_MS = 60 * 60 * 1000;
export const MAX_STREAMS_PER_USER = 20;

export const EVENT_PAGE_SIZE_DEFAULT = 20;
export const EVENT_PAGE_SIZE_MAX = 100;

export const ENDPOINT_TOKEN_BYTES = 24;
export const ENDPOINT_NAME_MAX_LENGTH = 100;
export const TARGET_URL_MAX_LENGTH = 2048;
