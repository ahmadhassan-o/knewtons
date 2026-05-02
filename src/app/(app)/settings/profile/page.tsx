// Profile settings page. Three sections — avatar (placeholder until the
// upload route grows a `kind=avatar` mode), personal info, password.
// Available to every signed-in user; no permission gate.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema/auth";
import { SettingsSection } from "@/components/owner/settings/section";
import { ProfileForm } from "@/components/owner/settings/profile-form";
import { PasswordForm } from "@/components/owner/settings/password-form";

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export default async function ProfileSettingsPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const [me] = await db
    .select({
      name: users.name,
      email: users.email,
      image: users.image,
      cnic: users.cnic,
    })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  if (!me) redirect("/sign-in");

  return (
    <div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Your profile
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Personal info and account password.
        </p>
      </header>

      <div className="mt-6 grid gap-5">
        <SettingsSection
          title="Profile photo"
          description="Avatar upload is coming soon. For now your initials are used everywhere."
        >
          <div className="flex items-center gap-4">
            <span className="grid size-16 place-items-center overflow-hidden rounded-full bg-primary-100 text-xl font-bold text-primary-700">
              {me.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={me.image} alt="Profile" className="size-full object-cover" />
              ) : (
                initialsOf(me.name)
              )}
            </span>
            <p className="text-xs text-muted-foreground">Avatar upload coming soon.</p>
          </div>
        </SettingsSection>

        <ProfileForm
          initial={{
            name: me.name,
            cnic: me.cnic,
            email: me.email,
          }}
        />

        <PasswordForm />
      </div>
    </div>
  );
}
