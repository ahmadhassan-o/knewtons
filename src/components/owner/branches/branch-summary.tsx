// Owner-facing read-only branch summary. Cards mirror the operational
// data the branch shell would surface, but every action is a no-op:
// owners stay strategic, branch admins do the work. The "View as
// branch admin" affordance is scaffolded but disabled until the
// elevation flow ships in a later phase.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ChevronRight,
  Home,
  Building2,
  GraduationCap,
  Briefcase,
  ClipboardList,
  DollarSign,
  Hourglass,
  AlertTriangle,
  BookOpen,
  Layers,
  Users,
  ShieldOff,
  Pencil,
  MoreVertical,
  ScrollText,
  Loader2,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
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
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RecentActivityCard } from "@/components/branch/summary/recent-activity-card";
import { BranchLoginCard } from "./branch-login-card";

export type BranchSummaryProps = {
  branch: {
    id: string;
    name: string;
    code: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    isHeadOffice: boolean;
    isActive: boolean;
    type: "school" | "college";
  };
  stats: {
    students: number;
    staff: number;
    inquiries: number;
    classes: number;
    sections: number;
    avgStudentsPerSection: number;
    thisMonthCollected: number;
    pending: number;
    defaulters: number;
  };
};

export function BranchSummary({ branch, stats }: BranchSummaryProps) {
  return (
    <div className="grid gap-6">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1 text-xs font-medium text-muted-foreground"
      >
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1 hover:text-primary-700"
        >
          <Home className="size-3.5" /> Dashboard
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <Link href="/branches" className="hover:text-primary-700">
          Branches
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <span className="truncate text-foreground">{branch.name}</span>
      </nav>

      {/* Header */}
      <header className="flex flex-col gap-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="size-5 text-primary-700" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              {branch.name}
            </h1>
            <span className="rounded bg-primary-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary-700">
              {branch.code}
            </span>
            <StatusPill active={branch.isActive} />
            {branch.isHeadOffice && (
              <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-accent-foreground">
                Head office
              </span>
            )}
            <BranchTypeBadge type={branch.type} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {branch.address ?? "No address on file."}
            {branch.phone && (
              <span className="ml-2 text-foreground">· {branch.phone}</span>
            )}
            {branch.email && (
              <span className="ml-2 text-muted-foreground">· {branch.email}</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href={`/branches/${branch.id}/audit`}>
              <ScrollText className="size-4" /> Audit log
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href={`/settings/branches?focus=${branch.id}`}>
              <Pencil className="size-4" /> Edit branch
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More actions">
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuItem
                disabled
                title="Coming with branch admin login flow"
              >
                <ShieldOff className="size-4" />
                View as branch admin
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryCard
          icon={<GraduationCap className="size-5" />}
          title="People"
          rows={[
            {
              label: "Total students",
              value: stats.students.toString(),
              icon: <Users className="size-3.5" />,
            },
            {
              label: "Total staff",
              value: stats.staff.toString(),
              icon: <Briefcase className="size-3.5" />,
            },
            {
              label: "Active inquiries",
              value: stats.inquiries.toString(),
              icon: <ClipboardList className="size-3.5" />,
            },
          ]}
          footer="Branch admins manage people"
        />

        <SummaryCard
          icon={<DollarSign className="size-5" />}
          title="This month's fees"
          rows={[
            {
              label: "Collected",
              value: formatPKR(stats.thisMonthCollected),
              icon: <DollarSign className="size-3.5" />,
            },
            {
              label: "Pending",
              value: formatPKR(stats.pending),
              icon: <Hourglass className="size-3.5" />,
            },
            {
              label: "Defaulters",
              value: stats.defaulters.toString(),
              icon: <AlertTriangle className="size-3.5" />,
              tone: stats.defaulters > 0 ? "warning" : undefined,
            },
          ]}
          footer="Branch admins manage fees"
        />

        <SummaryCard
          icon={<BookOpen className="size-5" />}
          title="Classes & sections"
          rows={[
            {
              label: "Total classes",
              value: stats.classes.toString(),
              icon: <BookOpen className="size-3.5" />,
            },
            {
              label: "Total sections",
              value: stats.sections.toString(),
              icon: <Layers className="size-3.5" />,
            },
            {
              label: "Avg students / section",
              value: String(stats.avgStudentsPerSection),
              icon: <Users className="size-3.5" />,
            },
          ]}
          footer="Branch admins manage classes"
        />

        <RecentActivityCard branchId={branch.id} />

        <BranchLoginCard branchId={branch.id} />
      </div>

      <BranchDangerZone branchId={branch.id} branchName={branch.name} isHeadOffice={branch.isHeadOffice} />

      <p className="text-center text-xs text-muted-foreground">
        Looking for an operation that&apos;s not here? Branch admins handle
        day-to-day work inside the branch.
      </p>
    </div>
  );
}

function BranchDangerZone({
  branchId,
  branchName,
  isHeadOffice,
}: {
  branchId: string;
  branchName: string;
  isHeadOffice: boolean;
}) {
  const router = useRouter();
  const deleteBranch = trpc.branch.delete.useMutation();
  const [open, setOpen] = React.useState(false);

  // Head office can't be deleted (matches deactivate guard).
  if (isHeadOffice) return null;

  async function handleDelete() {
    try {
      await deleteBranch.mutateAsync({ branchId });
      toast.success(`Deleted ${branchName}.`);
      setOpen(false);
      router.push("/branches");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Could not delete branch.",
      );
    }
  }

  return (
    <section className="rounded-2xl border border-danger/30 bg-danger-bg/20 p-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-danger-fg">
            Delete branch
          </h3>
          <p className="mt-1 max-w-xl text-xs text-muted-foreground">
            Permanently removes the branch and everything that cascades from
            it (classes, exams, attendance, fee categories, branch
            credentials). Refused while students, staff, or vouchers are
            still attached.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 border-danger/40 text-danger-fg hover:bg-danger-bg"
          onClick={() => setOpen(true)}
        >
          <Trash2 className="size-4" /> Delete branch
        </Button>
      </header>

      <AlertDialog
        open={open}
        onOpenChange={(o) => (!o ? setOpen(false) : null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {branchName}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the branch and every record attached to
              it (classes, exams, attendance, fee categories, branch
              credentials). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteBranch.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              disabled={deleteBranch.isPending}
              onClick={handleDelete}
            >
              {deleteBranch.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Delete branch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
        active
          ? "bg-success-bg text-success-fg ring-success/20"
          : "bg-background-subtle text-muted-foreground ring-border-soft",
      )}
    >
      {active ? "Active" : "Archived"}
    </span>
  );
}

function BranchTypeBadge({ type }: { type: "school" | "college" }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
        type === "college"
          ? "bg-info-bg text-info-fg ring-info/20"
          : "bg-primary-100 text-primary-700 ring-primary-200",
      )}
      title="Branch type. Determines voucher behaviour: schools use single-payment vouchers; colleges support installment plans."
    >
      {type === "college" ? "College" : "School"}
    </span>
  );
}

type SummaryRow = {
  label: string;
  value: string;
  icon?: React.ReactNode;
  tone?: "warning";
};

function SummaryCard({
  icon,
  title,
  rows,
  emptyMessage,
  footer,
}: {
  icon: React.ReactNode;
  title: string;
  rows: SummaryRow[];
  emptyMessage?: string;
  footer: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col rounded-2xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]"
    >
      <header className="flex items-center gap-2 border-b border-border-soft px-5 py-3">
        <span className="text-primary-700">{icon}</span>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </header>
      <div className="flex flex-1 flex-col gap-2 px-5 py-4">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {emptyMessage ?? "No data."}
          </p>
        ) : (
          rows.map((r) => (
            <div
              key={r.label}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                {r.icon}
                {r.label}
              </span>
              <span
                className={cn(
                  "font-heading text-base font-semibold tabular-nums",
                  r.tone === "warning"
                    ? "text-warning-fg"
                    : "text-foreground",
                )}
              >
                {r.value}
              </span>
            </div>
          ))
        )}
      </div>
      <footer className="border-t border-border-soft bg-background-subtle/40 px-5 py-2 text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
        {footer}
      </footer>
    </motion.section>
  );
}
