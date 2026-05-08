// Inline platform-admin action on /admin/tenants/[id]: lets a super
// admin switch a branch's `type` between school/college after the
// fact. This is the only post-create override path — owners and
// branch admins can never touch this column themselves.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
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

type Type = "school" | "college";

export function BranchTypeAction({
  branchId,
  branchName,
  currentType,
}: {
  branchId: string;
  branchName: string;
  currentType: Type;
}) {
  const router = useRouter();
  const setType = trpc.branch.setType.useMutation();
  const [open, setOpen] = React.useState(false);
  const [target, setTarget] = React.useState<Type>(
    currentType === "school" ? "college" : "school",
  );

  React.useEffect(() => {
    if (open) {
      setTarget(currentType === "school" ? "college" : "school");
    }
  }, [open, currentType]);

  async function handleConfirm() {
    if (target === currentType) {
      setOpen(false);
      return;
    }
    try {
      await setType.mutateAsync({ branchId, type: target });
      toast.success(`Branch type changed to ${target}.`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change type.");
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          aria-label={`Edit type for ${branchName}`}
        >
          Edit type
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Change branch type</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">{branchName}</span> is
            currently a <strong>{currentType}</strong>. Switching changes how
            vouchers behave: schools track per-month receipts; colleges support
            installment plans. Existing vouchers won&apos;t be migrated.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="grid grid-cols-2 gap-2 pt-2">
          {(["school", "college"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setTarget(v)}
              className={cn(
                "rounded-lg border px-3 py-2 text-sm font-medium capitalize transition",
                target === v
                  ? "border-primary-600 bg-primary-50 text-primary-700"
                  : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
              )}
            >
              {v}
            </button>
          ))}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={setType.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={setType.isPending || target === currentType}
            onClick={handleConfirm}
          >
            {setType.isPending && <Loader2 className="size-4 animate-spin" />}
            Change to {target}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
