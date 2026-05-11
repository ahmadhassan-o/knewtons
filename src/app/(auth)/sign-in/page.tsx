// Email/password sign-in. Cream page, white card, page enters with the
// standard `pageEnter`, card scales in subtly on mount. Moss focus rings.
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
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

export default function SignInPage() {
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
    const { error } = await authClient.signIn.email({ email, password });
    if (error) {
      setLoading(false);
      setError(error.message ?? "Sign in failed");
      return;
    }
    // Resolve the role-aware landing path on the server. Falls back to
    // /dashboard if the call errors so the user is never stranded on the
    // sign-in page.
    let target = "/dashboard";
    try {
      const res = await utils.auth.getDefaultLanding.fetch();
      if (res?.path) target = res.path;
    } catch {
      // swallow — fallback already set
    }
    setLoading(false);
    router.push(target);
    router.refresh();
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
            <CardTitle className="text-xl font-bold tracking-tight md:text-2xl">Welcome back</CardTitle>
            <CardDescription>Sign in to your Knewtons account.</CardDescription>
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
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <Link
                    href="#"
                    className="text-xs font-medium text-primary-600 hover:text-primary-700 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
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
              <Button type="submit" variant="action" className="w-full" disabled={loading}>
                {loading ? "Signing in…" : "Sign in"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </motion.div>
      <p className="mt-6 text-sm text-muted-foreground">
        New to Knewtons?{" "}
        <Link href="/sign-up" className="font-medium text-primary-600 hover:text-primary-700 hover:underline">
          Sign up free →
        </Link>
      </p>
    </motion.div>
  );
}
