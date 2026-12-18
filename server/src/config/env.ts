// NodeNext needs the compiled file's path, so .ts files are imported as .js.
import { z } from 'zod';
import { DEFAULT_PORT, JWT_SECRET_MIN_LENGTH } from './constants.js';

// Shipped in .env.example before it was left empty; long enough to pass the length check.
const OLD_JWT_SECRET_PLACEHOLDER = '<replace-with-a-long-random-string>';

// Webhook URLs are built as PUBLIC_URL + '/hooks/<token>', so it must be a bare origin.
function isHttpOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_PORT),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
  JWT_SECRET: z
    .string()
    .min(JWT_SECRET_MIN_LENGTH, `must be at least ${JWT_SECRET_MIN_LENGTH} characters`)
    .refine(
      (value) => value !== OLD_JWT_SECRET_PLACEHOLDER,
      'is still the example placeholder; generate a real secret',
    ),
  // A hop count, never "true": trusting every proxy lets clients fake their IP.
  TRUST_PROXY: z.coerce
    .number('must be a whole number of proxy hops')
    .int('must be a whole number of proxy hops')
    .min(0, 'must be 0 or more')
    .default(0),
  // Lets replays reach localhost and private networks. For local development only.
  ALLOW_PRIVATE_TARGETS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  PUBLIC_URL: z
    .string()
    .trim()
    .refine(
      isHttpOrigin,
      'must be an http(s) origin such as https://hooks.example.com, with no path or credentials',
    )
    .transform((value) => value.replace(/\/+$/, '')),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid environment variables:\n${problems.join('\n')}`);
  }
  return result.data;
}
