// "Set head" dialog — picks a member to assign as the in-charge person
// for a branch. Lighter than the full add/edit dialog because the only
// thing changing is one foreign key.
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

type Member = { id: string; name: string; email: string };

export function SetHeadDialog({
  open,
  onOpenChange,
  branchId,
  branchName,
  initialHeadUserId,
  members,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branchId: string;
  branchName: string;
  initialHeadUserId: string | null;
  members: Member[];
  onSaved: () => void | Promise<void>;
}) {
  const setHead = trpc.branch.setHead.useMutation();
  const [selected, setSelected] = React.useState<string | null>(initialHeadUserId);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) setSelected(initialHeadUserId);
  }, [open, initialHeadUserId]);

  async function save() {
    setSubmitting(true);
    try {
      await setHead.mutateAsync({ id: branchId, headUserId: selected });
      toast.success("Branch head updated.");
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Set head — {branchName}</DialogTitle>
          <DialogDescription>
            Pick the in-charge person for this branch. They must already be an active member.
          </DialogDescription>
        </DialogHeader>

        <Field label="Branch head">
          <select
            value={selected ?? ""}
            onChange={(e) => setSelected(e.target.value || null)}
            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            <option value="">— Not assigned —</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.email}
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
