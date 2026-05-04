// Inquiries tab — admission funnel UI lands in 8d. Placeholder for now,
// but the count badge already reflects new + contacted inquiries because
// the backend procedures shipped in 8a.
import { ClipboardList } from "lucide-react";
import { db } from "@/db";
import { gateBranchAccess } from "@/lib/branch-gate";
import { getPeopleTabCounts } from "@/lib/people-counts";
import { PeopleHeader } from "@/components/branch/people/people-header";

export default async function BranchInquiriesPage({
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
        active="inquiries"
        studentsCount={counts.students}
        staffCount={counts.staff}
        inquiriesCount={counts.inquiries}
      />
      <div className="mt-2 rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary-100 text-primary-700">
          <ClipboardList className="size-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-foreground">
          Admission inquiries
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Capture parent walk-ins, schedule tests, and convert to admissions —
          coming with the inquiry UI in 8d.
        </p>
        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary-700">
          Coming in 8d
        </span>
      </div>
    </div>
  );
}
