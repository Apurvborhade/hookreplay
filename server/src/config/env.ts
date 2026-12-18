// Note on imports: with "module": "NodeNext", TypeScript requires the path of
// the COMPILED file, so .ts files are imported with a .js extension.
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

export type Env = z.infer<typeof envSchema>;

/**
 * Validates environment variables and returns them typed and defaulted.
 * Throws one error listing every problem, so the developer can fix them all at once.
 * Takes the source as an argument so tests do not have to touch process.env.
 */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment variables:\n${problems.join('\n')}`);
  }
  return result.data;
}
