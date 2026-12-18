import { z } from 'zod';
import { DEFAULT_PORT } from './constants.js';

// Only the variables the code uses so far. Later steps add theirs here.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_PORT),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
});

/**
 * Validates environment variables and returns them typed and defaulted.
 * Throws one error listing every problem, so the developer can fix them all at once.
 * Takes the source as an argument so tests do not have to touch process.env.
 */
export function loadEnv(source = process.env) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment variables:\n${problems.join('\n')}`);
  }
  return result.data;
}
