// Branch settings page. Five stacked cards: contact info, working days,
// academic year (read-only here — the institution owns it), school
// timings, quick links. Server vets manage_students; the cards
// themselves disable their save buttons when canEdit is false so a user
// who only has view_students can read but not write.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { BranchInfoCard } from "@/components/branch/settings/branch-info-card";
import { WorkingDaysCard } from "@/components/branch/settings/working-days-card";
import { AcademicYearCard } from "@/components/branch/settings/academic-year-card";
import { AcademicTermsCard } from "@/components/branch/settings/academic-terms-card";
import { SchoolTimingsCard } from "@/components/branch/settings/school-timings-card";
import { QuickLinksCard } from "@/components/branch/settings/quick-links-card";

export default async function BranchSettingsPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  const { branch, role } = await gateBranchAccess(branchId, "view_students");
  const canEdit = hasPermission(role, "manage_students");

  return (
    <div className="grid gap-5">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
          Branch settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Contact info, working days, and school timings for{" "}
          <span className="font-medium text-foreground">{branch.name}</span>.
        </p>
      </header>

      <BranchInfoCard branch={branch} canEdit={canEdit} />
      <WorkingDaysCard branch={branch} canEdit={canEdit} />
      <AcademicYearCard />
      <AcademicTermsCard branch={branch} canEdit={canEdit} />
      <SchoolTimingsCard branch={branch} canEdit={canEdit} />
      <QuickLinksCard branchId={branchId} />
    </div>
  );
}
