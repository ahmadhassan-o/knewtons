// Add staff page. Server vets manage_team; the form itself is client-side.
import Link from "next/link";
import { gateBranchAccess } from "@/lib/branch-gate";
import { StaffForm } from "@/components/branch/people/staff-form";

export default async function BranchStaffNewPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  await gateBranchAccess(branchId, "manage_team");

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Add staff
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Add a teacher or admin to this branch. Optionally mint a login.
          </p>
        </div>
        <Link
          href={`/b/${branchId}/people/staff`}
          className="text-sm font-medium text-primary-700 hover:text-primary-800"
        >
          Cancel
        </Link>
      </header>
      <StaffForm branchId={branchId} />
    </div>
  );
}
