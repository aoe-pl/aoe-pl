import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  /**
   * Specify your server-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars.
   */
  server: {
    AUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string()
        : z.string().optional(),
    AUTH_DISCORD_ID: z.string(),
    AUTH_DISCORD_SECRET: z.string(),
    DATABASE_URL: z.string(),
    // PostgreSQL Database Configuration
    POSTGRES_HOST: z.string().default("localhost"),
    POSTGRES_PORT: z.coerce.number().default(5432),
    POSTGRES_USER: z.string().default("aoepl"),
    POSTGRES_PASSWORD: z.string().default("aoeplpassword"),
    POSTGRES_DB: z.string().default("aoepl"),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DISCORD_WEBHOOK_URL: z.string().url().optional(),
    MATCH_SCHEDULED_DISCORD_WEBHOOK_URL: z.string().url().optional(),
    REGISTERED_DISCORD_WEBHOOK_URL: z.string().url().optional(),
    DISCORD_INVITE_URL: z.string().url().optional(),
    PRIVACY_CONTACT_EMAIL: z.string().email().optional(),
    DISCORD_ROLE_API_URL: z.string().optional(),
    DISCORD_ROLE_API_SECRET: z.string().optional(),
    SITE_URL: z.string().url().optional(),
    TWITCH_CLIENT_ID: z.string().optional(),
    TWITCH_CLIENT_SECRET: z.string().optional(),
  },

  /**
   * Specify your client-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars. To expose them to the client, prefix them with
   * `NEXT_PUBLIC_`.
   */
  client: {
    // NEXT_PUBLIC_CLIENTVAR: z.string(),
  },

  /**
   * You can't destruct `process.env` as a regular object in the Next.js edge runtimes (e.g.
   * middlewares) or client-side so we need to destruct manually.
   */
  runtimeEnv: {
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_DISCORD_ID: process.env.AUTH_DISCORD_ID,
    AUTH_DISCORD_SECRET: process.env.AUTH_DISCORD_SECRET,
    DATABASE_URL:
      process.env.DATABASE_URL ||
      `postgresql://${process.env.POSTGRES_USER || "aoepl"}:${process.env.POSTGRES_PASSWORD || "aoeplpassword"}@${process.env.POSTGRES_HOST || "localhost"}:${process.env.POSTGRES_PORT || "5432"}/${process.env.POSTGRES_DB || "aoepl"}`,
    POSTGRES_HOST: process.env.POSTGRES_HOST,
    POSTGRES_PORT: process.env.POSTGRES_PORT,
    POSTGRES_USER: process.env.POSTGRES_USER,
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD,
    POSTGRES_DB: process.env.POSTGRES_DB,
    NODE_ENV: process.env.NODE_ENV,
    DISCORD_WEBHOOK_URL: process.env.DISCORD_WEBHOOK_URL,
    MATCH_SCHEDULED_DISCORD_WEBHOOK_URL:
      process.env.MATCH_SCHEDULED_DISCORD_WEBHOOK_URL,
    REGISTERED_DISCORD_WEBHOOK_URL: process.env.REGISTERED_DISCORD_WEBHOOK_URL,
    DISCORD_INVITE_URL: process.env.DISCORD_INVITE_URL,
    PRIVACY_CONTACT_EMAIL: process.env.PRIVACY_CONTACT_EMAIL,
    DISCORD_ROLE_API_URL: process.env.DISCORD_ROLE_API_URL,
    DISCORD_ROLE_API_SECRET: process.env.DISCORD_ROLE_API_SECRET,
    SITE_URL: process.env.SITE_URL,
    TWITCH_CLIENT_ID: process.env.TWITCH_CLIENT_ID,
    TWITCH_CLIENT_SECRET: process.env.TWITCH_CLIENT_SECRET,
  },
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
   * `SOME_VAR=''` will throw an error.
   */
  emptyStringAsUndefined: true,
});
