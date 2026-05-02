// Shown after team.invite (and team.resendInvite) succeeds. The temp
// password is displayed once — the inviter is expected to relay it
// manually until we wire up email delivery. The whole credentials block
// copies in one click.
"use client";
import * as React from "react";
import { Copy, Check } from "lucide-react";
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
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  email: string;
  tempPassword: string;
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite created</DialogTitle>
          <DialogDescription>
            Send these credentials to <strong className="text-foreground">{email}</strong>.
            The user will be prompted to change their password on first sign-in.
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
          Email delivery will be added later — for now please send these manually
          (WhatsApp / SMS / email).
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
