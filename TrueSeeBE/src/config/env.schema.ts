import { z } from 'zod';
import { parseServiceAccount } from './service-account.js';

const intInRange = (
  min: number,
  max: number,
  fallback: number,
): z.ZodDefault<z.ZodCoercedNumber> =>
  z.coerce.number().int().min(min).max(max).default(fallback);

const optionalNonEmpty = z.string().trim().min(1).optional();

const originList = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .refine(
    (origins) => origins.every((o) => /^https?:\/\/[^\s/*]+$/.test(o)),
    'must be a comma-separated list of origins like https://app.example.com',
  );

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: intInRange(1, 65535, 3000),
    HOST: z.string().min(1).default('0.0.0.0'),
    DATABASE_URL: z
      .string({ error: 'is required' })
      .refine(
        (value) => /^postgres(ql)?:\/\/[^\s]+$/.test(value),
        'must be a postgresql:// URL',
      ),
    DB_CONNECT_TIMEOUT_MS: intInRange(1000, 120000, 30000),
    DB_POOL_MAX: intInRange(1, 100, 10),
    HEALTH_DB_TIMEOUT_MS: intInRange(100, 1900, 1500),
    AUTH_ACCESS_TTL_SECONDS: intInRange(1, 86400, 900),
    AUTH_REFRESH_TTL_SECONDS: intInRange(1, 2592000, 604800),
    AUTH_LOGIN_MAX_FAILURES: intInRange(1, 100, 5),
    AUTH_LOGIN_WINDOW_SECONDS: intInRange(1, 86400, 900),
    CLOUDINARY_CLOUD_NAME: optionalNonEmpty,
    CLOUDINARY_API_KEY: optionalNonEmpty,
    CLOUDINARY_API_SECRET: optionalNonEmpty,
    LIVEKIT_URL: optionalNonEmpty,
    LIVEKIT_API_KEY: optionalNonEmpty,
    LIVEKIT_API_SECRET: optionalNonEmpty,
    FIREBASE_SERVICE_ACCOUNT: optionalNonEmpty.transform((value, ctx) => {
      if (value === undefined) return undefined;
      const account = parseServiceAccount(value);
      if (account) return account;
      ctx.addIssue({
        code: 'custom',
        message: 'must be a Firebase service account key (JSON or base64)',
      });
      return z.NEVER;
    }),
    WEB_ORIGINS: originList,
    WEB_DIST_DIR: optionalNonEmpty,
    LOG_FORMAT: z.enum(['pretty', 'json']).optional(),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
      .default('info'),
  })
  .superRefine((env, ctx) => {
    const name = env.CLOUDINARY_CLOUD_NAME;
    const key = env.CLOUDINARY_API_KEY;
    const secret = env.CLOUDINARY_API_SECRET;
    const present = [name, key, secret].filter(Boolean).length;
    if (present > 0 && present < 3) {
      for (const variable of [
        'CLOUDINARY_CLOUD_NAME',
        'CLOUDINARY_API_KEY',
        'CLOUDINARY_API_SECRET',
      ] as const) {
        if (!env[variable]) {
          ctx.addIssue({
            code: 'custom',
            path: [variable],
            message:
              'must be set together with the other CLOUDINARY_* variables (or leave all unset)',
          });
        }
      }
    }

    const lkUrl = env.LIVEKIT_URL;
    const lkKey = env.LIVEKIT_API_KEY;
    const lkSecret = env.LIVEKIT_API_SECRET;
    const lkPresent = [lkUrl, lkKey, lkSecret].filter(Boolean).length;
    if (lkPresent > 0 && lkPresent < 3) {
      for (const variable of [
        'LIVEKIT_URL',
        'LIVEKIT_API_KEY',
        'LIVEKIT_API_SECRET',
      ] as const) {
        if (!env[variable]) {
          ctx.addIssue({
            code: 'custom',
            path: [variable],
            message:
              'must be set together with the other LIVEKIT_* variables (or leave all unset)',
          });
        }
      }
    }
  })
  .transform((env) => ({
    ...env,
    LOG_FORMAT:
      env.LOG_FORMAT ?? (env.NODE_ENV === 'development' ? 'pretty' : 'json'),
  }));

export type Env = z.output<typeof envSchema>;

export interface EnvError {
  variable: string;
  message: string;
}

export type ParseEnvResult =
  { ok: true; env: Env } | { ok: false; errors: EnvError[] };

export function parseEnv(
  raw: Record<string, string | undefined>,
): ParseEnvResult {
  const result = envSchema.safeParse(raw);
  if (result.success) {
    return { ok: true, env: result.data };
  }
  const errors = result.error.issues.map((issue) => ({
    variable: String(issue.path[0] ?? 'unknown'),
    // Zod messages describe the rule only; input values (which may be secrets) are never included.
    message: issue.message,
  }));
  return { ok: false, errors };
}
