/**
 * Run this from your Mac terminal to apply the ARRIVED migration:
 *   node apply-migration.mjs
 */
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const env = readFileSync(path.join(__dirname, '.env.local'), 'utf8');
const dbUrl = env.match(/^DATABASE_URL=(.+)$/m)?.[1]?.trim();
if (!dbUrl) { console.error('DATABASE_URL not found in .env.local'); process.exit(1); }

// Find pg in pnpm node_modules
const req = createRequire(path.join(__dirname, 'package.json'));
let pg;
try { pg = req('pg'); }
catch { 
  // Try pnpm path
  const pgMod = await import(path.join(__dirname, 'node_modules/.pnpm/pg@8.22.0/node_modules/pg/lib/index.js'));
  pg = pgMod.default;
}

const { Client } = pg;
const client = new Client({ connectionString: dbUrl, connectionTimeoutMillis: 20000 });
await client.connect();
console.log('✅ Connected to Neon DB');

// 1. Add ARRIVED to OrderStatus enum
const enumCheck = await client.query(`SELECT enumlabel FROM pg_enum pe JOIN pg_type pt ON pt.oid = pe.enumtypid WHERE pt.typname = 'OrderStatus'`);
const existing = enumCheck.rows.map(r => r.enumlabel);
console.log('Current OrderStatus values:', existing.join(', '));
if (!existing.includes('ARRIVED')) {
  await client.query(`ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'ARRIVED'`);
  console.log('✅ Added ARRIVED to OrderStatus enum');
} else { console.log('✅ ARRIVED already exists'); }

// 2. Create DeliveryOtp table
await client.query(`
  CREATE TABLE IF NOT EXISTS "DeliveryOtp" (
    "id" TEXT NOT NULL, "orderId" TEXT NOT NULL, "otpHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL, "attempts" INTEGER NOT NULL DEFAULT 0,
    "invalidatedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeliveryOtp_pkey" PRIMARY KEY ("id")
  )
`);
await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS "DeliveryOtp_orderId_key" ON "DeliveryOtp"("orderId")`);
await client.query(`CREATE INDEX IF NOT EXISTS "DeliveryOtp_orderId_idx" ON "DeliveryOtp"("orderId")`);
// Add FK only if not already present
const fkCheck = await client.query(`SELECT constraint_name FROM information_schema.table_constraints WHERE table_name='DeliveryOtp' AND constraint_name='DeliveryOtp_orderId_fkey'`);
if (!fkCheck.rows.length) await client.query(`ALTER TABLE "DeliveryOtp" ADD CONSTRAINT "DeliveryOtp_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
console.log('✅ DeliveryOtp table ready');

// 3. Create DeviceToken table
await client.query(`
  CREATE TABLE IF NOT EXISTS "DeviceToken" (
    "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'android',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeviceToken_pkey" PRIMARY KEY ("id")
  )
`);
await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS "DeviceToken_token_key" ON "DeviceToken"("token")`);
await client.query(`CREATE INDEX IF NOT EXISTS "DeviceToken_userId_idx" ON "DeviceToken"("userId")`);
const fkCheck2 = await client.query(`SELECT constraint_name FROM information_schema.table_constraints WHERE table_name='DeviceToken' AND constraint_name='DeviceToken_userId_fkey'`);
if (!fkCheck2.rows.length) await client.query(`ALTER TABLE "DeviceToken" ADD CONSTRAINT "DeviceToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
console.log('✅ DeviceToken table ready');

// 4. Add arrivedAt column to DeliveryAssignment
await client.query(`ALTER TABLE "DeliveryAssignment" ADD COLUMN IF NOT EXISTS "arrivedAt" TIMESTAMP(3)`);
console.log('✅ DeliveryAssignment.arrivedAt column ready');

// 5. Record in _prisma_migrations
const migTbl = await client.query(`SELECT table_name FROM information_schema.tables WHERE table_name='_prisma_migrations'`);
if (migTbl.rows.length) {
  const done = await client.query(`SELECT 1 FROM _prisma_migrations WHERE migration_name='20261220140000_otp_fcm_arrived'`);
  if (!done.rows.length) {
    await client.query(`INSERT INTO _prisma_migrations(id,checksum,finished_at,migration_name,logs,rolled_back_at,started_at,applied_steps_count) VALUES(gen_random_uuid()::text,'manual-apply',now(),'20261220140000_otp_fcm_arrived',null,null,now(),1)`);
    console.log('✅ Migration recorded in _prisma_migrations');
  }
}

await client.end();
console.log('\n🎉 All done! Restart your API server now (Ctrl+C then npm run dev).');
