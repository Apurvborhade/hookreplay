export const DEFAULT_PORT = 3000;

// Short, so a down database gives a quick 503 instead of a hanging request.
export const DB_SERVER_SELECTION_TIMEOUT_MS = 5_000;

export const SHUTDOWN_GRACE_MS = 10_000;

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

export const EVENT_PAGE_SIZE_DEFAULT = 20;
export const EVENT_PAGE_SIZE_MAX = 100;

export const ENDPOINT_TOKEN_BYTES = 24;
export const ENDPOINT_NAME_MAX_LENGTH = 100;
export const TARGET_URL_MAX_LENGTH = 2048;
