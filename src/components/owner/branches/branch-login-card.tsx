// Branch login section on the owner-side summary. Fetches the linked
// service-user's email + last-sign-in timestamp via tRPC; never
// touches the password (set-once, hashed, gone). Three dialogs:
//   • Edit email — when login is unset OR the owner wants to switch the
//     branch sign-in address. Requires re-supplying a password too.
//   • Reset password — rotates the credential row's hash.
//   • Toggle login — flips branches.login_enabled.
//
// Sign-in URL is constructed from window.location.origin so dev/prod
// hosts both work without a config flag.
"use client";
import * as React from "react";
import { motion } from "framer-motion";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  KeyRound,
  Copy,
  Check,
  Power,
  PowerOff,
  Pencil,
  RefreshCw,
  Loader2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";

export function BranchLoginCard({ branchId }: { branchId: string }) {
  const utils = trpc.useUtils();
  const info = trpc.branch.getLoginInfo.useQuery({ branchId });
  const setCreds = trpc.branch.setLoginCredentials.useMutation();
  const resetPwd = trpc.branch.resetLoginPassword.useMutation();
  const toggleLogin = trpc.branch.toggleLogin.useMutation();

  const [editOpen, setEditOpen] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const signInUrl = React.useMemo(() => {
    if (typeof window === "undefined") return "/sign-in/branch";
    return `${window.location.origin}/sign-in/branch`;
  }, []);

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(signInUrl);
      setCopied(true);
      toast.success("Sign-in URL copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy — select the URL and copy manually.");
    }
  }

  async function onToggle() {
    if (!info.data) return;
    try {
      await toggleLogin.mutateAsync({
        branchId,
        enabled: !info.data.loginEnabled,
      });
      toast.success(
        info.data.loginEnabled ? "Branch sign-in disabled." : "Branch sign-in enabled.",
      );
      await utils.branch.getLoginInfo.invalidate({ branchId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update.");
    }
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]"
    >
      <header className="flex items-center gap-2 border-b border-border-soft px-5 py-3">
        <span className="text-primary-700">
          <KeyRound className="size-5" />
        </span>
        <h2 className="text-sm font-semibold text-foreground">Branch login</h2>
        {info.data && (
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
              info.data.loginEnabled
                ? info.data.isSet
                  ? "bg-success-bg text-success-fg ring-success/20"
                  : "bg-background-subtle text-muted-foreground ring-border-soft"
                : "bg-warning-bg text-warning-fg ring-warning/20",
            )}
          >
            {info.data.loginEnabled
              ? info.data.isSet
                ? "Enabled"
                : "Not set"
              : "Disabled"}
          </span>
        )}
      </header>

      <div className="flex flex-1 flex-col gap-3 px-5 py-4 text-sm">
        {info.isLoading ? (
          <Skeleton className="h-20" />
        ) : !info.data || !info.data.isSet ? (
          <>
            <p className="text-sm text-muted-foreground">
              No sign-in credentials set yet. The branch admin can't access{" "}
              <span className="font-mono">/sign-in/branch</span> until you add
              an email + password.
            </p>
            <Button
              variant="action"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="self-start"
            >
              <Pencil className="size-4" /> Set credentials
            </Button>
          </>
        ) : (
          <>
            <div>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Login email
              </p>
              <p className="mt-0.5 break-all font-mono text-sm text-foreground">
                {info.data.email}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Last sign-in
              </p>
              <p
                className="mt-0.5 text-sm text-foreground"
                title={
                  info.data.lastLoginAt
                    ? format(info.data.lastLoginAt, "PPpp")
                    : undefined
                }
              >
                {info.data.lastLoginAt
                  ? formatDistanceToNow(info.data.lastLoginAt, {
                      addSuffix: true,
                    })
                  : "Never"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Sign-in URL
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-background-subtle px-2 py-1 font-mono text-xs text-foreground">
                  {signInUrl}
                </code>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={copyUrl}
                  aria-label="Copy sign-in URL"
                >
                  {copied ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
              </div>
            </div>

            <div className="mt-1 flex flex-wrap gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditOpen(true)}
              >
                <Pencil className="size-4" /> Edit email
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setResetOpen(true)}
              >
                <RefreshCw className="size-4" /> Reset password
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={onToggle}
                disabled={toggleLogin.isPending}
              >
                {toggleLogin.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : info.data.loginEnabled ? (
                  <PowerOff className="size-4" />
                ) : (
                  <Power className="size-4" />
                )}
                {info.data.loginEnabled ? "Disable login" : "Enable login"}
              </Button>
            </div>
          </>
        )}
      </div>

      <footer className="border-t border-border-soft bg-background-subtle/40 px-5 py-2 text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
        Owner-managed credentials
      </footer>

      <SetEmailDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        branchId={branchId}
        currentEmail={info.data?.email ?? ""}
        isPending={setCreds.isPending}
        onSave={async (values) => {
          await setCreds.mutateAsync({
            branchId,
            email: values.email,
            password: values.password,
          });
          await utils.branch.getLoginInfo.invalidate({ branchId });
          toast.success("Branch credentials saved.");
          setEditOpen(false);
        }}
      />

      <ResetPasswordDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        isPending={resetPwd.isPending}
        onReset={async (newPassword) => {
          await resetPwd.mutateAsync({ branchId, newPassword });
          await utils.branch.getLoginInfo.invalidate({ branchId });
          toast.success("Branch password reset.");
          setResetOpen(false);
        }}
      />
    </motion.section>
  );
}

function SetEmailDialog({
  open,
  onOpenChange,
  branchId,
  currentEmail,
  isPending,
  onSave,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  currentEmail: string;
  isPending: boolean;
  onSave: (values: { email: string; password: string }) => Promise<void>;
}) {
  void branchId;
  const [email, setEmail] = React.useState(currentEmail);
  const [password, setPassword] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setEmail(currentEmail);
      setPassword("");
    }
  }, [open, currentEmail]);

  const canSubmit =
    email.trim().length > 0 && /\S+@\S+\.\S+/.test(email) && password.length >= 8;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {currentEmail ? "Edit branch login" : "Set branch login"}
          </DialogTitle>
          <DialogDescription>
            {currentEmail
              ? "Changing either field rotates the credentials. Both required."
              : "Set the email + password the branch admin will use to sign in."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="Login email">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="head-office@abcschool.com"
              autoComplete="off"
            />
          </Field>
          <Field label="Password" hint="At least 8 characters">
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </Field>
        </div>
        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            onClick={() =>
              onSave({ email: email.trim(), password }).catch((e) => {
                toast.error(e instanceof Error ? e.message : "Could not save.");
              })
            }
            disabled={!canSubmit || isPending}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({
  open,
  onOpenChange,
  isPending,
  onReset,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  isPending: boolean;
  onReset: (newPassword: string) => Promise<void>;
}) {
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setNewPassword("");
      setConfirmPassword("");
    }
  }, [open]);

  const canSubmit =
    newPassword.length >= 8 && newPassword === confirmPassword;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset branch password</DialogTitle>
          <DialogDescription>
            The previous password stops working immediately. Share the new
            one with the branch admin out-of-band.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field label="New password" hint="At least 8 characters">
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </Field>
          <Field
            label="Confirm new password"
            error={
              confirmPassword.length > 0 && confirmPassword !== newPassword
                ? "Doesn't match"
                : undefined
            }
          >
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </Field>
        </div>
        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            onClick={() =>
              onReset(newPassword).catch((e) => {
                toast.error(e instanceof Error ? e.message : "Could not reset.");
              })
            }
            disabled={!canSubmit || isPending}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Reset password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
