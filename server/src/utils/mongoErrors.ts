const DUPLICATE_KEY = 11000;

/** True for a unique-index violation, optionally only on the given field. */
export function isDuplicateKeyError(err: unknown, field?: string): boolean {
  if (typeof err !== 'object' || err === null || !('code' in err) || err.code !== DUPLICATE_KEY) {
    return false;
  }
  if (!field) return true;
  return 'keyPattern' in err && typeof err.keyPattern === 'object' && err.keyPattern !== null
    ? field in err.keyPattern
    : false;
}
