// drizzle-kit config: schemas live in src/db/schema, migrations land in
// src/db/migrations. DATABASE_URL is loaded from .env.local for local dev.
import { config } from "dotenv";
config({ path: ".env.local", override: true });
config({ path: ".env" });
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  strict: true,
  verbose: true,
});
