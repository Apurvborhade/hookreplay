import mongoose from 'mongoose';
import { DB_SERVER_SELECTION_TIMEOUT_MS } from './constants.js';

// Fail fast instead of queueing queries while disconnected. Without this, a
// request during an outage would hang rather than return 503.
mongoose.set('bufferCommands', false);
mongoose.set('strictQuery', true);

const CONNECTED = 1;

export async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: DB_SERVER_SELECTION_TIMEOUT_MS });
}

export async function disconnectDb() {
  await mongoose.disconnect();
}

/** Returns true only if the database answers a ping right now. */
export async function pingDb() {
  if (mongoose.connection.readyState !== CONNECTED) return false;
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

const UNAVAILABLE_ERROR_NAMES = new Set([
  'MongoNetworkError',
  'MongoNotConnectedError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
]);

/** True for errors that mean "the database cannot be reached", which become 503. */
export function isDbUnavailableError(err) {
  return UNAVAILABLE_ERROR_NAMES.has(err?.name);
}
