import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../../src/config/db.js';

// A real mongod process per test file, so tests behave like production MongoDB.
let mongod;

export async function startTestDb() {
  mongod = await MongoMemoryServer.create();
  await connectDb(mongod.getUri());
}

export async function stopTestDb() {
  await disconnectDb();
  await mongod?.stop();
}
