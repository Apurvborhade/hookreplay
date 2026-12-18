import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { BCRYPT_ROUNDS } from '../config/constants.js';
import { User, type UserDocument } from '../models/user.model.js';
import { AppError } from '../utils/AppError.js';

export type PublicUser = {
  id: string;
  email: string;
  createdAt: Date;
};

const DUPLICATE_KEY = 11000;

// Built field by field, so passwordHash can never reach a response.
export function toPublicUser(user: UserDocument): PublicUser {
  return { id: user.id, email: user.email, createdAt: user.createdAt };
}

function invalidCredentials(): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === DUPLICATE_KEY;
}

// Compared against when the email is unknown, so both login failures cost the same time.
let dummyHash: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash('not-a-real-password', BCRYPT_ROUNDS);
  return dummyHash;
}

export async function register(email: string, password: string): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const user = await User.create({ email, passwordHash });
    return toPublicUser(user);
  } catch (err) {
    // The unique index decides between simultaneous sign-ups; no check-then-insert race.
    if (isDuplicateKeyError(err)) {
      throw new AppError(409, 'EMAIL_TAKEN', 'Email is already registered');
    }
    throw err;
  }
}

export async function login(email: string, password: string): Promise<PublicUser> {
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
  if (!user) {
    await bcrypt.compare(password, await getDummyHash());
    throw invalidCredentials();
  }
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) throw invalidCredentials();
  return toPublicUser(user);
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  const user = await User.findById(id);
  return user ? toPublicUser(user) : null;
}
