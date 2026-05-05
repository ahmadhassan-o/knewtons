// Team list: active members table + (collapsible) pending invites table.
// Owns dialog state for invite / role change / remove confirm / resend
// confirm. The invite + resend success modal reuses the same component.
"use client";
import * as React from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Plus,
  Settings as SettingsIcon,
  Trash2,
  RotateCw,
  X,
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
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import { InviteDialog } from "./invite-dialog";
import { InviteSuccessDialog } from "./invite-success-dialog";
import { ChangeRoleDialog } from "./change-role-dialog";

type Member = {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: Role;
  branchName: string | null;
  branchCode: string | null;
  createdAt: Date;
  invitedAt: Date | null;
  acceptedAt: Date | null;
};

const ROLE_BADGE_TINTS: Record<Role, string> = {
  owner: "bg-accent/15 text-primary-700 ring-accent/30",
  branch_admin: "bg-info-bg text-info-fg ring-info/20",
  accountant: "bg-success-bg text-success-fg ring-success/20",
  receptionist: "bg-primary-100 text-primary-700 ring-primary-200",
  academic_coordinator: "bg-warning-bg text-warning-fg ring-warning/20",
  teacher: "bg-background-subtle text-foreground ring-border-soft",
  class_teacher: "bg-background-subtle text-foreground ring-border-soft",
  hr: "bg-background-subtle text-foreground ring-border-soft",
  student: "bg-background-subtle text-foreground ring-border-soft",
  parent: "bg-background-subtle text-foreground ring-border-soft",
};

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

export function TeamList({
  branches,
  currentUserId,
  currentUserRole,
}: {
  branches: { id: string; name: string; code: string; isHeadOffice: boolean }[];
  currentUserId: string;
  currentUserRole: Role;
}) {
  const utils = trpc.useUtils();
  const [branchFilter, setBranchFilter] = React.useState<string>("all");
  const [showPending, setShowPending] = React.useState(true);

  const teamQuery = trpc.team.list.useQuery({
    branchId: branchFilter === "all" ? undefined : branchFilter,
    includePending: true,
  });
  const remove = trpc.team.removeMember.useMutation();
  const resend = trpc.team.resendInvite.useMutation();

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [success, setSuccess] = React.useState<{
    email: string;
    tempPassword: string;
    emailSent: boolean;
    emailError?: string;
  } | null>(null);
  const [changingRole, setChangingRole] = React.useState<Member | null>(null);
  const [confirmRemove, setConfirmRemove] = React.useState<Member | null>(null);
  const [confirmResend, setConfirmResend] = React.useState<Member | null>(null);

  const refresh = async () => {
    await utils.team.list.invalidate();
  };

  function rowsToMembers(
    rows: NonNullable<typeof teamQuery.data>["active"] | NonNullable<typeof teamQuery.data>["pending"],
  ): Member[] {
    return rows.map((r) => ({
      membershipId: r.membership.id,
      userId: r.user.id,
      name: r.user.name,
      email: r.user.email,
      image: r.user.image,
      role: r.membership.role as Role,
      branchName: r.branch?.name ?? null,
      branchCode: r.branch?.code ?? null,
      createdAt: r.membership.createdAt,
      invitedAt: r.membership.invitedAt,
      acceptedAt: r.membership.acceptedAt,
    }));
  }

  const active = teamQuery.data ? rowsToMembers(teamQuery.data.active) : [];
  const pending = teamQuery.data ? rowsToMembers(teamQuery.data.pending) : [];

  async function handleRemove(member: Member) {
    try {
      await remove.mutateAsync({ membershipId: member.membershipId });
      toast.success(`${member.name} removed.`);
      setConfirmRemove(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove");
    }
  }

  async function handleResend(member: Member) {
    try {
      const result = await resend.mutateAsync({ membershipId: member.membershipId });
      setConfirmResend(null);
      setSuccess({
        email: result.email,
        tempPassword: result.tempPassword,
        emailSent: result.emailSent,
        emailError: result.emailError,
      });
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not resend invite");
    }
  }

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Team
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Invite teachers, accountants, and admins to your institution.
          </p>
        </div>
        <Button variant="action" onClick={() => setInviteOpen(true)}>
          <Plus className="size-4" /> Invite member
        </Button>
      </header>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Branch
          </span>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          >
            <option value="all">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={showPending}
            onChange={(e) => setShowPending(e.target.checked)}
            className="size-4 rounded border-input accent-primary-600"
          />
          Show pending invites
        </label>
      </div>

      {teamQuery.isLoading ? (
        <div className="mt-5 grid gap-3">
          <Skeleton className="h-32 rounded-xl" />
        </div>
      ) : (
        <>
          <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
            <header className="flex items-center justify-between border-b border-border-soft bg-background-subtle px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                Active members ({active.length})
              </h2>
            </header>
            {active.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-muted-foreground">
                No active members in this view.
              </p>
            ) : (
              <MembersTable
                members={active}
                currentUserId={currentUserId}
                kind="active"
                onChangeRole={(m) => setChangingRole(m)}
                onRemove={(m) => setConfirmRemove(m)}
              />
            )}
          </section>

          {showPending && pending.length > 0 && (
            <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
              <header className="flex items-center justify-between border-b border-border-soft bg-warning-bg/50 px-5 py-3">
                <h2 className="text-sm font-semibold text-foreground">
                  Pending invites ({pending.length})
                </h2>
              </header>
              <MembersTable
                members={pending}
                currentUserId={currentUserId}
                kind="pending"
                onChangeRole={(m) => setChangingRole(m)}
                onRemove={(m) => setConfirmRemove(m)}
                onResend={(m) => setConfirmResend(m)}
              />
            </section>
          )}
        </>
      )}

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        branches={branches}
        onInvited={(r) => {
          setSuccess(r);
          void refresh();
        }}
      />

      {success && (
        <InviteSuccessDialog
          open={!!success}
          onOpenChange={(next) => {
            if (!next) setSuccess(null);
          }}
          email={success.email}
          tempPassword={success.tempPassword}
          emailSent={success.emailSent}
          emailError={success.emailError}
        />
      )}

      {changingRole && (
        <ChangeRoleDialog
          open={!!changingRole}
          onOpenChange={(next) => {
            if (!next) setChangingRole(null);
          }}
          membershipId={changingRole.membershipId}
          memberName={changingRole.name}
          currentRole={changingRole.role}
          requesterIsOwner={currentUserRole === "owner"}
          onSaved={refresh}
        />
      )}

      <AlertDialog
        open={!!confirmRemove}
        onOpenChange={(next) => {
          if (!next) setConfirmRemove(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {confirmRemove?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They lose access immediately. Their historical data is preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              onClick={() => confirmRemove && handleRemove(confirmRemove)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!confirmResend}
        onOpenChange={(next) => {
          if (!next) setConfirmResend(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resend invite?</AlertDialogTitle>
            <AlertDialogDescription>
              We'll generate a new temp password for{" "}
              <strong className="text-foreground">{confirmResend?.email}</strong>.
              The previous password will stop working.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmResend && handleResend(confirmResend)}
            >
              Generate new password
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MembersTable({
  members,
  currentUserId,
  kind,
  onChangeRole,
  onRemove,
  onResend,
}: {
  members: Member[];
  currentUserId: string;
  kind: "active" | "pending";
  onChangeRole: (m: Member) => void;
  onRemove: (m: Member) => void;
  onResend?: (m: Member) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
          <tr>
            <th className="px-5 py-3 text-left font-semibold">Name</th>
            <th className="px-3 py-3 text-left font-semibold">Email</th>
            <th className="px-3 py-3 text-left font-semibold">Role</th>
            <th className="px-3 py-3 text-left font-semibold">Branch</th>
            <th className="px-3 py-3 text-left font-semibold">
              {kind === "pending" ? "Invited" : "Joined"}
            </th>
            <th className="px-5 py-3 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => {
            const isSelf = m.userId === currentUserId;
            return (
              <tr
                key={m.membershipId}
                className="group border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/40"
              >
                <td className="px-5 py-3 align-middle">
                  <div className="flex items-center gap-2">
                    <span className="grid size-7 place-items-center rounded-full bg-primary-100 text-[11px] font-semibold text-primary-700">
                      {initialsOf(m.name)}
                    </span>
                    <span className="font-medium text-foreground">
                      {m.name}
                      {isSelf && (
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          (you)
                        </span>
                      )}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 align-middle text-muted-foreground">
                  {m.email}
                </td>
                <td className="px-3 py-3 align-middle">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                      ROLE_BADGE_TINTS[m.role],
                    )}
                  >
                    {ROLE_LABELS[m.role]}
                  </span>
                </td>
                <td className="px-3 py-3 align-middle text-muted-foreground">
                  {m.branchName ? (
                    <span className="inline-flex items-center gap-1.5">
                      {m.branchName}
                      {m.branchCode && (
                        <span className="rounded bg-primary-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary-700">
                          {m.branchCode}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span>—</span>
                  )}
                </td>
                <td className="px-3 py-3 align-middle text-muted-foreground">
                  {kind === "pending"
                    ? m.invitedAt
                      ? format(m.invitedAt, "MMM d, yyyy")
                      : "—"
                    : format(m.createdAt, "MMM d, yyyy")}
                </td>
                <td className="px-5 py-3 align-middle text-right">
                  <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    {kind === "pending" && onResend && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onResend(m)}
                        aria-label={`Resend invite for ${m.name}`}
                      >
                        <RotateCw className="size-4" />
                      </Button>
                    )}
                    {!isSelf && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onChangeRole(m)}
                        aria-label={`Change role for ${m.name}`}
                      >
                        <SettingsIcon className="size-4" />
                      </Button>
                    )}
                    {!isSelf && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onRemove(m)}
                        aria-label={`Remove ${m.name}`}
                        className="hover:text-danger-fg"
                      >
                        {kind === "pending" ? (
                          <X className="size-4" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
