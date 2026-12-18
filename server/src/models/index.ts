import { User } from './user.model.js';

/** Call after connecting. The unique email index is what makes duplicate sign-ups impossible. */
export async function ensureIndexes(): Promise<void> {
  await User.createIndexes();
}
