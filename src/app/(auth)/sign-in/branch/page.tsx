// Branch sign-in. Public route, parallel to /sign-in but distinct
// chrome (cyan accent strip in the title) so an admin sees they're on
// the right flow. Auth goes through the standard
// authClient.signIn.email path against the branch's auto-minted
// service user; on success a tRPC procedure resolves the branch and
// redirects to /b/<branchId>/dashboard.
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Building2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Logo } from "@/components/brand/logo";
import { pageEnter } from "@/lib/motion";

export default function BranchSignInPage() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: authError } = await authClient.signIn.email({
      email,
      password,
    });
    if (authError) {
      setLoading(false);
      // Standard "invalid credentials" message — don't reveal whether
      // the email exists or the password is wrong.
      setError("Invalid email or password.");
      try {
        await utils.client.branchAuth.recordFailure.mutate({ email });
      } catch {
        // best-effort
      }
      return;
    }
    try {
      const res = await utils.client.branchAuth.completeSignIn.mutate({});
      if (!res.ok) {
        await authClient.signOut();
        setLoading(false);
        setError(res.message ?? "Branch sign-in is not available.");
        return;
      }
      setLoading(false);
      router.push(`/b/${res.branchId}/dashboard`);
      router.refresh();
    } catch (e) {
      setLoading(false);
      setError(e instanceof Error ? e.message : "Could not finish sign-in.");
    }
  }

  return (
    <motion.div
      {...pageEnter}
      className="flex min-h-screen flex-1 flex-col items-center justify-center bg-[linear-gradient(135deg,#f1f0fa_0%,#ffffff_100%)] px-4 py-12"
    >
      <div className="mb-8">
        <Logo size="lg" href="/" />
      </div>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.32, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md"
      >
        <Card className="border border-border-soft bg-card shadow-[0_8px_30px_-20px_rgba(20,26,16,0.18)]">
          <CardHeader className="text-center">
            <span className="mx-auto mb-2 inline-flex size-10 items-center justify-center rounded-full bg-primary-50 text-primary-700">
              <Building2 className="size-5" />
            </span>
            <CardTitle className="text-xl font-bold tracking-tight md:text-2xl">
              Branch sign-in
            </CardTitle>
            <CardDescription>
              Sign in with your branch credentials provided by the institution
              owner.
            </CardDescription>
          </CardHeader>
          <form onSubmit={onSubmit}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {error && (
                <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                  {error}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex flex-col gap-3">
              <Button
                type="submit"
                variant="action"
                className="w-full"
                disabled={loading}
              >
                {loading ? "Signing in…" : "Sign in to branch"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </motion.div>
      <p className="mt-6 text-sm text-muted-foreground">
        Are you the institution owner?{" "}
        <Link
          href="/sign-in"
          className="font-medium text-primary-600 hover:text-primary-700 hover:underline"
        >
          Sign in here →
        </Link>
      </p>
    </motion.div>
  );
}
