// Side-effect-only module: loads .env.local then .env into process.env at import
// time. Standalone scripts (seed, ad-hoc tooling) should `import "./loadEnv"`
// BEFORE any module that touches @/env, so the env validator sees a populated
// environment. Next.js runtime loads .env.local on its own and never reaches here.
import { config } from "dotenv";

config({ path: ".env.local", override: true });
config({ path: ".env" });
