import { verifyMailTransport } from "../../../../packages/email/src/config/service";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../../../../packages/database/src/client";
import { configWarnings } from "../config/runtime";

/**
 * Startup diagnostics. A database that is missing migrations makes many endpoints fail with
 * "column does not exist", which reaches users as a generic error. Detect it at boot and say
 * exactly what to run.
 */

export const schemaState: { pending: string[]; checked: boolean; error?: string } = { pending: [], checked: false };

function migrationsDir() {
  const candidates = [
    path.resolve(process.cwd(), "../../packages/database/prisma/migrations"),
    path.resolve(process.cwd(), "packages/database/prisma/migrations"),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

export async function checkMigrations() {
  const dir = migrationsDir();
  if (!dir) {
    schemaState.checked = true;
    return schemaState;
  }
  const expected = fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, "migration.sql"))).sort();
  try {
    const rows: Array<{ migration_name: string }> = await prisma.$queryRaw`
      SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    const applied = new Set(rows.map((r) => r.migration_name));
    schemaState.pending = expected.filter((n) => !applied.has(n));
  } catch (e: any) {
    schemaState.error = /_prisma_migrations/.test(String(e?.message)) ? "no _prisma_migrations table" : "could not read migrations";
  }
  schemaState.checked = true;
  return schemaState;
}

export async function runStartupChecks() {
  for (const w of configWarnings()) console.warn(JSON.stringify({ level: "warn", message: "config_warning", detail: w }));
  // SMTP login check runs in the background so a slow mail server never delays startup.
  void verifyMailTransport().then((r) => {
    if (r.ok) console.info(JSON.stringify({ level: "info", message: "email_ready", detail: r.detail }));
    else
      console.error(
        JSON.stringify({
          level: "error",
          message: "email_not_ready",
          detail: r.detail,
          fix: "Check NODEMAILER_USER / NODEMAILER_PASS in .env.local. For Gmail use a 16-character App Password, not your normal password.",
        }),
      );
  });
  const state = await checkMigrations();
  if (state.pending.length) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "database_migrations_pending",
        pending: state.pending,
        fix: "Run: cd packages/database && pnpm exec prisma migrate deploy   (then restart the API)",
      }),
    );
    console.error(`\n  ✖ DATABASE IS MISSING ${state.pending.length} MIGRATION(S): ${state.pending.join(", ")}\n    Login and other endpoints will fail until you run:\n    cd packages/database && pnpm exec prisma migrate deploy\n`);
  }
}
