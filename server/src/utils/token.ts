import { randomBytes } from 'node:crypto';
import { ENDPOINT_TOKEN_BYTES } from '../config/constants.js';

/** 24 random bytes as base64url: 32 URL-safe characters, unguessable. */
export function generateEndpointToken(): string {
  return randomBytes(ENDPOINT_TOKEN_BYTES).toString('base64url');
}
