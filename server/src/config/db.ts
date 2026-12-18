import mongoose from 'mongoose';
import { DB_SERVER_SELECTION_TIMEOUT_MS } from './constants.js';

// Without this, queries made while disconnected hang instead of failing with 503.
mongoose.set('bufferCommands', false);
mongoose.set('strictQuery', true);
// Mongoose otherwise creates collections and indexes the moment a model is defined, which is
// before connecting and fails with buffering off. ensureIndexes() does it after connecting.
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);

export async function connectDb(uri: string): Promise<void> {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: DB_SERVER_SELECTION_TIMEOUT_MS });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

export async function pingDb(): Promise<boolean> {
  const { db, readyState } = mongoose.connection;
  if (readyState !== mongoose.ConnectionStates.connected || !db) return false;
  try {
    await db.admin().ping();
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

export function isDbUnavailableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (UNAVAILABLE_ERROR_NAMES.has(err.name)) return true;
  // Before the first connection succeeds, Mongoose throws a plain MongooseError instead.
  return (
    err instanceof mongoose.Error &&
    mongoose.connection.readyState !== mongoose.ConnectionStates.connected
  );
}
