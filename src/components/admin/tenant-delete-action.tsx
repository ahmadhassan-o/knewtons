// Per-row delete action on /admin/tenants. Refuses on the server when
// the subscription is active, but we surface a hint here too so the
// platform admin doesn't even try.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function TenantDeleteAction({
  institutionId,
  institutionName,
  subscriptionStatus,
  branchCount,
  memberCount,
}: {
  institutionId: string;
  institutionName: string;
  subscriptionStatus: string;
  branchCount: number;
  memberCount: number;
}) {
  const router = useRouter();
  const deleteTenant = trpc.admin.deleteTenant.useMutation();
  const [open, setOpen] = React.useState(false);
  const isActive = subscriptionStatus === "active";

  async function handleDelete() {
    try {
      await deleteTenant.mutateAsync({ institutionId });
      toast.success(`Deleted ${institutionName}.`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Could not delete tenant.",
      );
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-danger-fg hover:bg-danger-bg"
          aria-label={`Delete ${institutionName}`}
        >
          <Trash2 className="size-3.5" /> Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {institutionName}?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">
              {institutionName}
            </span>{" "}
            has <strong>{branchCount}</strong> branch
            {branchCount === 1 ? "" : "es"} and{" "}
            <strong>{memberCount}</strong> member
            {memberCount === 1 ? "" : "s"}. Permanently delete? This cannot
            be undone — every student, voucher, attendance row, exam, and
            audit log under this tenant will be removed.
            {isActive && (
              <span className="mt-2 block rounded-md border border-danger/30 bg-danger-bg/40 px-2 py-1.5 text-xs text-danger-fg">
                Subscription is currently active. Cancel it first from the
                tenant detail page.
              </span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteTenant.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            className="bg-danger text-white hover:bg-danger-fg"
            disabled={deleteTenant.isPending || isActive}
            onClick={handleDelete}
          >
            {deleteTenant.isPending && (
              <Loader2 className="size-4 animate-spin" />
            )}
            Delete tenant
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
