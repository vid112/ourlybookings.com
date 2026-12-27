import { z } from "zod";

const duration = (fallback: string) => z.string().regex(/^[1-9]\d*[smhd]$/).default(fallback)
  .transform((value) => Number(value.slice(0, -1)) * ({ s: 1, m: 60, h: 3600, d: 86400 }[value.slice(-1)] ?? 1))
  .pipe(z.number().int().positive().max(90 * 86400));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().regex(/^mongodb(?:\+srv)?:\/\//),
  FRONTEND_URL: z.url(),
  ADMIN_URL: z.url().transform((url) => new URL(url).origin),
  ADMIN_JWT_SECRET: z.string().min(32),
  ADMIN_REFRESH_SECRET: z.string().min(32),
  POST_AD_JWT_SECRET: z.string().min(32),
  POST_AD_REFRESH_SECRET: z.string().min(32),
  OTP_SECRET: z.string().min(32),
  ADMIN_ACCESS_TOKEN_EXPIRY: duration("15m"),
  ADMIN_REFRESH_TOKEN_EXPIRY: duration("7d"),
  POST_AD_ACCESS_TOKEN_EXPIRY: duration("15m"),
  POST_AD_REFRESH_TOKEN_EXPIRY: duration("30d"),
  OTP_LENGTH: z.coerce.number().pipe(z.literal(6)).default(6),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().min(1).max(5).default(5),
  OTP_RESEND_SECONDS: z.coerce.number().int().min(60).default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(5),
  MEDIA_API_URL: z.url().default("http://localhost:4000"),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_REGION: z.string().default("auto"),
  R2_ENDPOINT: z.string().optional(),
  R2_PUBLIC_URL: z.union([z.url(), z.literal("")]).optional(),
  MAX_IMAGE_SIZE_MB: z.coerce.number().int().min(1).max(10).default(5),
  IMAGE_QUALITY: z.coerce.number().int().min(1).max(100).default(85),
  MAX_IMAGES_PER_AD: z.coerce.number().int().min(1).max(10).default(10),
  APP_URL: z.url().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: z.enum(["true", "false"]).optional(),
  SMTP_FROM_NAME: z.string().optional(),
  SMTP_FROM_EMAIL: z.string().optional(),
  COOKIE_SECRET: z.string().min(32),
  COOKIE_DOMAIN: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
});

export type AppEnvironment = z.infer<typeof envSchema>;

export function validateEnvironment(config: Record<string, unknown>): AppEnvironment {
  const result = envSchema.safeParse({
    ...config,
    DATABASE_URL: config.DATABASE_URL || config.MONGODB_URI,
    ADMIN_URL: config.ADMIN_URL ?? (config.NODE_ENV === "production"
      ? "https://admin.ourlybookings.com"
      : "http://localhost:3001"),
  });
  if (!result.success) {
    throw new Error(`Invalid environment configuration: ${z.prettifyError(result.error)}`);
  }
  const values = result.data;
  if (new Set([values.ADMIN_JWT_SECRET, values.ADMIN_REFRESH_SECRET,
    values.POST_AD_JWT_SECRET, values.POST_AD_REFRESH_SECRET, values.OTP_SECRET]).size !== 5) {
    throw new Error("Session and OTP secrets must be independent");
  }
  return values;
}
