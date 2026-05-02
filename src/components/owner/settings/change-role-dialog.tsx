// Change-role modal. Same role list comes from team.getRoleOptions; the
// owner gets the special-case "owner" entry merged in (the server allows
// promoting to owner only when the requester is themselves an owner).
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";
import { ROLE_LABELS, type Role } from "@/lib/permissions";

type AllowedRole = Role;

export function ChangeRoleDialog({
  open,
  onOpenChange,
  membershipId,
  memberName,
  currentRole,
  /** Whether the requester is an owner (controls "owner" eligibility). */
  requesterIsOwner,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  membershipId: string;
  memberName: string;
  currentRole: Role;
  requesterIsOwner: boolean;
  onSaved: () => void | Promise<void>;
}) {
  const rolesQuery = trpc.team.getRoleOptions.useQuery(undefined, {
    enabled: open,
  });
  const changeRole = trpc.team.changeRole.useMutation();
  const [selected, setSelected] = React.useState<AllowedRole>(currentRole);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) setSelected(currentRole);
  }, [open, currentRole]);

  // Owners get an extra "owner" option merged in — but the server still
  // refuses self-promotion + only-owner demotion, so a determined user
  // can't bypass those checks via the dropdown.
  const options: AllowedRole[] = React.useMemo(() => {
    const base = (rolesQuery.data ?? []) as AllowedRole[];
    return requesterIsOwner ? Array.from(new Set<AllowedRole>(["owner", ...base])) : base;
  }, [rolesQuery.data, requesterIsOwner]);

  async function save() {
    if (selected === currentRole) {
      onOpenChange(false);
      return;
    }
    setSubmitting(true);
    try {
      await changeRole.mutateAsync({ membershipId, role: selected as never });
      toast.success("Role updated.");
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change role");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change role</DialogTitle>
          <DialogDescription>
            Update <strong className="text-foreground">{memberName}</strong>'s role.
          </DialogDescription>
        </DialogHeader>

        <Field label="New role">
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value as AllowedRole)}
            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            {options.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </Field>

        <DialogFooter className="-mx-5 -mb-5 px-5 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="action" onClick={save} disabled={submitting}>
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
