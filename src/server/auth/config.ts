import { PrismaAdapter } from "@auth/prisma-adapter";
import { type DefaultSession, type NextAuthConfig } from "next-auth";
import type { Adapter } from "next-auth/adapters";
import DiscordProvider from "next-auth/providers/discord";

import { env } from "@/env";
import { db } from "@/server/db";

/**
 * The User model no longer has email columns. Auth.js still passes these fields
 * for OAuth users, so remove them before Prisma writes to the database.
 */
function stripUserEmail<T extends object>(user: T): T {
  const data = { ...user } as Record<string, unknown>;
  delete data.email;
  delete data.emailVerified;
  return data as T;
}

const prismaAdapter = PrismaAdapter(db);
const adapter = {
  ...prismaAdapter,
  createUser: (user) => prismaAdapter.createUser!(stripUserEmail(user)),
  updateUser: (user) => prismaAdapter.updateUser!(stripUserEmail(user)),
  // Users are identified by their Discord account, not by email.
  getUserByEmail: async () => null,
} satisfies Adapter;

/**
 * Module augmentation for `next-auth` types. Allows us to add custom properties to the `session`
 * object and keep type safety.
 *
 * @see https://next-auth.js.org/getting-started/typescript#module-augmentation
 */
declare module "next-auth" {
  interface Session extends DefaultSession {
    user: {
      id: string;
      // ...other properties
      // role: UserRole;
    } & DefaultSession["user"];
  }

  // interface User {
  //   // ...other properties
  //   // role: UserRole;
  // }
}

/**
 * Options for NextAuth.js used to configure adapters, providers, callbacks, etc.
 *
 * @see https://next-auth.js.org/configuration/options
 */
export const authConfig = {
  providers: [
    DiscordProvider({
      clientId: env.AUTH_DISCORD_ID,
      clientSecret: env.AUTH_DISCORD_SECRET,
      issuer: "https://discord.com",
      authorization: {
        url: "https://discord.com/api/oauth2/authorize",
        params: { scope: "identify" },
      },
    }),
    /**
     * ...add more providers here.
     *
     * Most other providers require a bit more work than the Discord provider. For example, the
     * GitHub provider requires you to add the `refresh_token_expires_in` field to the Account
     * model. Refer to the NextAuth.js docs for the provider you want to use. Example:
     *
     * @see https://next-auth.js.org/providers/github
     */
  ],
  adapter,
  pages: {
    signIn: "/signin",
    signOut: "/signout",
  },
  callbacks: {
    session: ({ session, user }) => ({
      ...session,
      user: {
        ...session.user,
        id: user.id,
      },
    }),
  },
} satisfies NextAuthConfig;
