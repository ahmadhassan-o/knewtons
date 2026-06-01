// Exams hub. Active / Published / Archived / Subjects tabs. Lists are
// paginated client-side because branch-level exam counts are tiny.
"use client";
import * as React from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  Plus,
  GraduationCap,
  Archive as ArchiveIcon,
  CheckCircle2,
  BookOpen,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SetupGate } from "@/components/branch/common/setup-gate";
import { ExamCardsList } from "./exam-cards-list";
import { SubjectsManager } from "./subjects-manager";
import { ExamCreateWizard } from "./exam-create-wizard";

type Tab = "active" | "published" | "archived" | "subjects";

const TABS: {
  id: Tab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "active", label: "Active", icon: GraduationCap },
  { id: "published", label: "Published", icon: CheckCircle2 },
  { id: "archived", label: "Archived", icon: ArchiveIcon },
  { id: "subjects", label: "Subjects", icon: BookOpen },
];

function asTab(v: string | null | undefined): Tab {
  if (v === "published" || v === "archived" || v === "subjects") return v;
  return "active";
}

export function ExamsHub({
  branchId,
  initialTab,
  canManage,
}: {
  branchId: string;
  initialTab: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const active = asTab(params.get("tab") ?? initialTab);
  const [createOpen, setCreateOpen] = React.useState(false);

  // Setup gate: exams need at least one class to attach to. We use the
  // same query the create wizard / lists use, so no parallel check. The
  // Subjects tab is institution-level (catalog management) and stays
  // open even with zero classes — that's where users add the prereqs
  // for class-subject assignments.
  const classListQuery = trpc.class.listForBranch.useQuery({ branchId });
  const hasClasses = (classListQuery.data?.length ?? 0) > 0;

  function setTab(tab: Tab) {
    const next = new URLSearchParams(params.toString());
    if (tab === "active") next.delete("tab");
    else next.set("tab", tab);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Exams &amp; Results
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Setup exams, enter marks, and publish result cards.
          </p>
        </div>
        {canManage && active !== "subjects" && hasClasses && (
          <Button variant="action" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> New exam
          </Button>
        )}
      </header>

      <nav className="mt-5 flex flex-wrap gap-1 border-b border-border-soft">
        {TABS.map((t) => {
          const isActive = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-sm font-medium transition",
                isActive
                  ? "border-b-2 border-primary-700 text-primary-700"
                  : "border-b-2 border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-5">
        {active !== "subjects" && !classListQuery.isLoading && !hasClasses ? (
          <SetupGate
            icon={<GraduationCap className="size-7" />}
            title="Add classes first"
            description="Exams attach to classes. Set up your branch's classes (and their subject assignments) before scheduling an exam."
            primaryCta={{
              label: "Set up classes",
              href: `/b/${branchId}/settings/classes`,
            }}
            secondaryCta={{
              label: "Manage subjects",
              href: `/b/${branchId}/exams?tab=subjects`,
            }}
          />
        ) : (
          <>
            {active === "active" && (
              <ExamCardsList
                branchId={branchId}
                statuses={["planned", "in_progress", "marks_entry"]}
                canManage={canManage}
              />
            )}
            {active === "published" && (
              <ExamCardsList
                branchId={branchId}
                statuses={["published"]}
                canManage={canManage}
              />
            )}
            {active === "archived" && (
              <ExamCardsList
                branchId={branchId}
                statuses={["archived"]}
                canManage={canManage}
              />
            )}
            {active === "subjects" && (
              <SubjectsManager branchId={branchId} canManage={canManage} />
            )}
          </>
        )}
      </div>

      {createOpen && (
        <ExamCreateWizard
          branchId={branchId}
          open={createOpen}
          onOpenChange={setCreateOpen}
        />
      )}
    </div>
  );
}
