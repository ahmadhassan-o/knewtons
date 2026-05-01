// Promote a user to platform admin: `pnpm admin:promote user@example.com`.
// `loadEnv` MUST be the first import — it populates process.env for @/env's
// validator before any DB modules are pulled in.
import "../src/db/loadEnv";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import { users } from "../src/db/schema/auth";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: pnpm admin:promote <email>");
    process.exit(1);
  }

  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email, isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    console.error(`No user found with email "${email}".`);
    console.error("Sign up first at /sign-up, then re-run this script.");
    process.exit(1);
  }

  if (user.isPlatformAdmin) {
    console.log(`${user.email} is already a platform admin. Nothing to do.`);
    process.exit(0);
  }

  await db
    .update(users)
    .set({ isPlatformAdmin: true, updatedAt: new Date() })
    .where(eq(users.id, user.id));

  console.log(`Promoted ${user.email} (${user.name}) to platform admin.`);
  console.log("Now sign out and sign back in to access /admin.");
  process.exit(0);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
