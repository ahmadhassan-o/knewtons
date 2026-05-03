// Branches list: active table + collapsible inactive section. Owns its
// own dialog state (add / edit / set-head / deactivate confirm) so the
// parent page can stay a thin server component.
"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  UserPlus,
  EyeOff,
  Eye,
  ChevronDown,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import { BranchDialog } from "./branch-dialog";
import { SetHeadDialog } from "./set-head-dialog";

type Branch = {
  id: string;
  institutionId: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  isHeadOffice: boolean;
  isActive: boolean;
  headUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Head = { id: string; name: string; email: string; image: string | null } | null;

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function BranchesList() {
  const utils = trpc.useUtils();
  const branchesQuery = trpc.branch.list.useQuery({ includeInactive: true });
  // Members for the head dropdown — active members only.
  const membersQuery = trpc.team.list.useQuery({ includePending: false });
  const deactivate = trpc.branch.deactivate.useMutation();
  const activate = trpc.branch.activate.useMutation();

  const [showInactive, setShowInactive] = React.useState(false);
  const [editing, setEditing] = React.useState<Branch | null>(null);
  const [settingHeadFor, setSettingHeadFor] = React.useState<Branch | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = React.useState<Branch | null>(null);

  const refresh = async () => {
    await utils.branch.list.invalidate();
  };

  const rows = branchesQuery.data ?? [];
  const active = rows.filter((r) => r.branch.isActive);
  const inactive = rows.filter((r) => !r.branch.isActive);

  const members = (membersQuery.data?.active ?? []).map((r) => ({
    id: r.user.id,
    name: r.user.name,
    email: r.user.email,
  }));

  async function handleDeactivate(id: string) {
    try {
      await deactivate.mutateAsync({ id });
      toast.success("Branch deactivated.");
      setConfirmDeactivate(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not deactivate");
    }
  }

  async function handleActivate(id: string) {
    try {
      await activate.mutateAsync({ id });
      toast.success("Branch activated.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not activate");
    }
  }

  if (branchesQuery.isLoading) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-10 rounded-lg" />
        <Skeleton className="h-32 rounded-lg" />
      </div>
    );
  }

  return (
    <div>
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Branches
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your campuses and physical locations.
          </p>
        </div>
        {/* Create flow lives in the multi-step wizard at /settings/branches/new
            (branch info → class structure → done). The in-page BranchDialog
            below is still used for editing existing branches. */}
        <Button variant="action" asChild>
          <Link href="/settings/branches/new">
            <Plus className="size-4" /> Add branch
          </Link>
        </Button>
      </header>

      <div className="mt-6 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <BranchesTable
          rows={active}
          onEdit={(b) => setEditing(b)}
          onSetHead={(b) => setSettingHeadFor(b)}
          actionLabel="deactivate"
          onAction={(b) => setConfirmDeactivate(b)}
        />
      </div>

      {inactive.length > 0 && (
        <section className="mt-5">
          <button
            type="button"
            onClick={() => setShowInactive((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-primary-700"
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                showInactive && "rotate-180",
              )}
            />
            {inactive.length} inactive {inactive.length === 1 ? "branch" : "branches"}
          </button>
          {showInactive && (
            <div className="mt-3 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
              <BranchesTable
                rows={inactive}
                onEdit={(b) => setEditing(b)}
                onSetHead={(b) => setSettingHeadFor(b)}
                actionLabel="activate"
                onAction={(b) => handleActivate(b.id)}
              />
            </div>
          )}
        </section>
      )}

      {editing && (
        <BranchDialog
          open={!!editing}
          onOpenChange={(next) => {
            if (!next) setEditing(null);
          }}
          branch={editing}
          members={members}
          onSaved={refresh}
        />
      )}
      {settingHeadFor && (
        <SetHeadDialog
          open={!!settingHeadFor}
          onOpenChange={(next) => {
            if (!next) setSettingHeadFor(null);
          }}
          branchId={settingHeadFor.id}
          branchName={settingHeadFor.name}
          initialHeadUserId={settingHeadFor.headUserId}
          members={members}
          onSaved={refresh}
        />
      )}

      <AlertDialog
        open={!!confirmDeactivate}
        onOpenChange={(next) => {
          if (!next) setConfirmDeactivate(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Deactivate {confirmDeactivate?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This branch will be hidden from operations but its data is preserved.
              You can reactivate it any time from the inactive list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              onClick={() =>
                confirmDeactivate && handleDeactivate(confirmDeactivate.id)
              }
            >
              Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function BranchesTable({
  rows,
  onEdit,
  onSetHead,
  actionLabel,
  onAction,
}: {
  rows: { branch: Branch; head: Head }[];
  onEdit: (b: Branch) => void;
  onSetHead: (b: Branch) => void;
  actionLabel: "deactivate" | "activate";
  onAction: (b: Branch) => void;
}) {
  if (rows.length === 0) {
    return (
      <p className="px-5 py-6 text-center text-sm text-muted-foreground">
        No branches in this list.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
          <tr>
            <th className="px-5 py-3 text-left font-semibold">Name</th>
            <th className="px-3 py-3 text-left font-semibold">Code</th>
            <th className="px-3 py-3 text-left font-semibold">Address</th>
            <th className="px-3 py-3 text-left font-semibold">Head</th>
            <th className="px-3 py-3 text-left font-semibold">Phone</th>
            <th className="px-5 py-3 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ branch: b, head }) => (
            <tr
              key={b.id}
              className="group border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/40"
            >
              <td className="px-5 py-3 align-top">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground">{b.name}</span>
                  {b.isHeadOffice && (
                    <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-accent-foreground">
                      Head office
                    </span>
                  )}
                </div>
              </td>
              <td className="px-3 py-3 align-top">
                <span className="rounded bg-primary-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary-700">
                  {b.code}
                </span>
              </td>
              <td className="px-3 py-3 align-top text-muted-foreground">
                {b.address ?? "—"}
              </td>
              <td className="px-3 py-3 align-top">
                {head ? (
                  <div className="flex items-center gap-2">
                    <span className="grid size-6 place-items-center rounded-full bg-primary-100 text-[10px] font-semibold text-primary-700">
                      {initialsOf(head.name)}
                    </span>
                    <span className="text-foreground">{head.name}</span>
                  </div>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className="px-3 py-3 align-top text-muted-foreground">
                {b.phone ?? "—"}
              </td>
              <td className="px-5 py-3 align-top text-right">
                <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onEdit(b)}
                    aria-label={`Edit ${b.name}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onSetHead(b)}
                    aria-label={`Set head of ${b.name}`}
                  >
                    <UserPlus className="size-4" />
                  </Button>
                  {!b.isHeadOffice && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onAction(b)}
                      aria-label={`${actionLabel} ${b.name}`}
                      className={
                        actionLabel === "deactivate"
                          ? "hover:text-danger-fg"
                          : "hover:text-success-fg"
                      }
                    >
                      {actionLabel === "deactivate" ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
