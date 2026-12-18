// Every limit and timing lives here, so they are easy to find and change.

export const DEFAULT_PORT = 3000;

// How long to wait for MongoDB before giving up. Short, so a down database
// produces a quick 503 instead of a request that hangs.
export const DB_SERVER_SELECTION_TIMEOUT_MS = 5_000;

// On shutdown, how long to let open requests finish before forcing an exit.
export const SHUTDOWN_GRACE_MS = 10_000;

// Largest JSON body accepted by /api routes (not by webhook capture).
export const API_JSON_LIMIT = '100kb';
