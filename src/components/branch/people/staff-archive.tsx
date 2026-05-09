// Soft-deleted staff list. Mirrors students-archive: row per archived
// staff member with delete metadata + a Restore CTA.
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, RotateCcw, Loader2, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function StaffArchive({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const archiveQuery = trpc.staff.list.useQuery({
    branchId,
    deletedOnly: true,
  });
  const restore = trpc.staff.restore.useMutation();
  const [restoring, setRestoring] = React.useState<{
    id: string;
    name: string;
  } | null>(null);

  async function handleRestore(id: string) {
    try {
      await restore.mutateAsync({ staffId: id });
      toast.success("Staff member restored.");
      setRestoring(null);
      await utils.staff.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not restore");
    }
  }

  const rows = archiveQuery.data ?? [];

  return (
    <div>
      <div className="mb-3">
        <Link
          href={`/b/${branchId}/staff`}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary-700"
        >
          <ArrowLeft className="size-3.5" />
          Staff
        </Link>
      </div>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Archived staff
        </h1>
        <p className="text-sm text-muted-foreground">
          Soft-deleted staff. Their employment history stays intact.
          Restoring re-activates the linked sign-in account.
        </p>
      </header>

      <div className="mt-5">
        {archiveQuery.isLoading ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
              <Trash2 className="size-5" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-foreground">
              Nothing in the archive
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              When you delete a staff member they show up here.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Staff #</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead>Deleted</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead className="w-32 text-right" aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.staff.id}>
                    <TableCell>
                      <span className="font-medium text-foreground">
                        {r.staff.firstName} {r.staff.lastName}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-[12px] text-muted-foreground">
                      {r.staff.staffIdNumber}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.staff.designation}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.staff.deletedAt
                        ? format(
                            new Date(r.staff.deletedAt as unknown as string),
                            "PPp",
                          )
                        : "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.staff.deleteReason ?? "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            setRestoring({
                              id: r.staff.id,
                              name: `${r.staff.firstName} ${r.staff.lastName}`,
                            })
                          }
                        >
                          <RotateCcw className="size-3.5" /> Restore
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <AlertDialog
        open={!!restoring}
        onOpenChange={(o) => (!o ? setRestoring(null) : null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Restore {restoring?.name ?? "staff"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The record returns to the active roster. If they had a sign-in
              account, it&apos;s re-enabled (when their employment status is
              still active).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restore.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={restore.isPending}
              onClick={() => restoring && handleRestore(restoring.id)}
            >
              {restore.isPending && <Loader2 className="size-4 animate-spin" />}
              Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
