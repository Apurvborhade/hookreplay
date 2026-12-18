import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../../src/config/db.js';

// A real mongod process per test file, so tests behave like production MongoDB.
let mongod: MongoMemoryServer | undefined;

export async function startTestDb(): Promise<void> {
  mongod = await MongoMemoryServer.create();
  await connectDb(mongod.getUri());
}

export async function stopTestDb(): Promise<void> {
  await disconnectDb();
  await mongod?.stop();
}
