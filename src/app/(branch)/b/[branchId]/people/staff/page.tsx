// Staff tab — shell-only for this prompt. The full staff list / detail
// flows land in 8d once the staff CRUD UI is designed.
import { Briefcase } from "lucide-react";
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { getPeopleTabCounts } from "@/lib/people-counts";
import { PeopleHeader } from "@/components/branch/people/people-header";

export default async function BranchStaffPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { branch } = await gateBranchAccess(branchId, "view_students");

  const counts = await getPeopleTabCounts(db, branchId, branch.institutionId);

  return (
    <div>
      <PeopleHeader
        branchId={branchId}
        active="staff"
        studentsCount={counts.students}
        staffCount={counts.staff}
        inquiriesCount={counts.inquiries}
      />
      <PlaceholderCard
        title="Staff directory"
        description="Teaching and non-teaching staff, transfers, and employment status — coming with the staff UI in 8d."
      />
    </div>
  );
}

function PlaceholderCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mt-2 rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary-100 text-primary-700">
        <Briefcase className="size-6" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-foreground">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {description}
      </p>
      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary-700">
        Coming in 8d
      </span>
    </div>
  );
}
