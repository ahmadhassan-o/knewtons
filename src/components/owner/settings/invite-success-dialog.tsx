// Shown after team.invite (and team.resendInvite) succeeds. If email
// delivery worked we celebrate quietly and offer a "Done" button. If it
// failed (or the email service isn't configured) we fall back to the
// manual-credentials sheet so the inviter can hand-deliver.
"use client";
import * as React from "react";
import { Copy, Check, MailCheck, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function InviteSuccessDialog({
  open,
  onOpenChange,
  email,
  tempPassword,
  emailSent,
  emailError,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  email: string;
  tempPassword: string;
  emailSent: boolean;
  emailError?: string;
}) {
  const [copied, setCopied] = React.useState(false);

  async function copy() {
    const text = `Email: ${email}\nTemp password: ${tempPassword}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Credentials copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy — select the text and copy manually.");
    }
  }

  if (emailSent) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mb-2 inline-flex size-10 items-center justify-center rounded-full bg-success-bg text-success-fg">
              <MailCheck className="size-5" />
            </div>
            <DialogTitle>Invitation sent</DialogTitle>
            <DialogDescription>
              We've emailed sign-in instructions to{" "}
              <strong className="text-foreground">{email}</strong>. They'll
              receive a sign-in link shortly.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="-mx-5 -mb-5 px-5 py-3">
            <Button variant="action" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-2 inline-flex size-10 items-center justify-center rounded-full bg-warning-bg text-warning-fg">
            <AlertTriangle className="size-5" />
          </div>
          <DialogTitle>Email could not be sent</DialogTitle>
          <DialogDescription>
            We created the account for{" "}
            <strong className="text-foreground">{email}</strong> but couldn't
            deliver the invite email
            {emailError ? <> ({emailError})</> : null}. Share these credentials
            manually with them.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-border-soft bg-background-subtle p-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Email
            </p>
            <p className="mt-0.5 select-all break-all font-mono text-sm text-foreground">
              {email}
            </p>
          </div>
          <div className="mt-3">
            <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              Temporary password
            </p>
            <p className="mt-0.5 select-all font-mono text-base font-semibold text-foreground">
              {tempPassword}
            </p>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          The user will be prompted to change this password on first sign-in.
        </p>

        <DialogFooter className="-mx-5 -mb-5 px-5 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button variant="action" onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Copy credentials"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
