import mongoose from 'mongoose';
import { DB_SERVER_SELECTION_TIMEOUT_MS } from './constants.js';

// Without this, queries made while disconnected hang instead of failing with 503.
mongoose.set('bufferCommands', false);
mongoose.set('strictQuery', true);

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
  return err instanceof Error && UNAVAILABLE_ERROR_NAMES.has(err.name);
}
