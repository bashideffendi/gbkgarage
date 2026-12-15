import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { audit } from "./audit";
import { db } from "./db";

// Better Auth: username (atau email untuk akun lama) + password, tanpa pendaftaran publik (SPEC 10.1, D117).
// Akun tim dibuat OWNER dari Pengaturan; untuk prototipe dibuat oleh seed dan migrasi akun demo.

export const auth = betterAuth({
  appName: "GBK Garage",
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 10,
  },
  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "MEKANIK" },
      active: { type: "boolean", input: false, defaultValue: true },
      mustChangePassword: { type: "boolean", input: false, defaultValue: true },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // Tanpa cookie cache: peran dan status aktif selalu dibaca dari DB.
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "authRateLimit",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-in/username": { window: 60, max: 10 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await db.user.findUnique({
            where: { id: session.userId },
            select: { active: true },
          });
          // Akun nonaktif tidak boleh mendapat sesi baru.
          if (!user?.active) return false;
        },
        after: async (session) => {
          await audit(db, {
            actorId: session.userId,
            action: "auth.login",
            entity: "user",
            entityId: session.userId,
            ip: session.ipAddress ?? null,
          });
        },
      },
    },
  },
  // nextCookies harus paling akhir supaya cookie dari plugin lain ikut terpasang.
  plugins: [username(), nextCookies()],
});
