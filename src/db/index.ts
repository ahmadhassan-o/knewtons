// Drizzle client + a long-lived pg pool. Re-use across requests; do not create
// a new client per request or you will exhaust connection slots.
if (!process.env.DATABASE_URL) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { config } = require("dotenv");
  config({ path: ".env.local", override: true });
  config({ path: ".env" });
}
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/env";
import * as schema from "./schema";

const globalForPool = globalThis as unknown as { knewtonsPool?: Pool };

export const pool =
  globalForPool.knewtonsPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
  });

if (env.NODE_ENV !== "production") globalForPool.knewtonsPool = pool;

export const db = drizzle(pool, { schema });
export type DB = typeof db;
export { schema };
