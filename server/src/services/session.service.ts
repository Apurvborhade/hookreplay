import jwt from 'jsonwebtoken';
import { SESSION_TTL_SECONDS } from '../config/constants.js';

const ALGORITHM = 'HS256';

export function createSessionToken(userId: string, secret: string): string {
  return jwt.sign({}, secret, {
    algorithm: ALGORITHM,
    subject: userId,
    expiresIn: SESSION_TTL_SECONDS,
  });
}

/** Returns the user id, or null for any token that is expired, altered or not ours. */
export function verifySessionToken(token: string, secret: string): string | null {
  try {
    // Pinning the algorithm blocks "alg: none" and algorithm-swap tokens.
    const payload = jwt.verify(token, secret, { algorithms: [ALGORITHM] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
