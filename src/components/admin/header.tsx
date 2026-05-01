// Admin top bar. Shows the platform-admin badge, the current user's name +
// email, and a sign-out button. Sign-out is a client interaction so the whole
// thing is a client component.
"use client";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";

export function AdminHeader({ userName, userEmail }: { userName: string; userEmail: string }) {
  const router = useRouter();
  async function handleSignOut() {
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }
  return (
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-8 py-3">
      <div className="flex items-center gap-3">
        <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Platform Admin
        </span>
        <span className="text-sm text-slate-500">Knewtons control panel</span>
      </div>
      <div className="flex items-center gap-4">
        <div className="text-right">
          <div className="text-sm font-medium text-slate-900">{userName}</div>
          <div className="text-xs text-slate-500">{userEmail}</div>
        </div>
        <Button variant="outline" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>
    </header>
  );
}
