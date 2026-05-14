// Bulk-import landing. Server vets manage_students; everything below
// the page header lives in the client-side <ImportWizard /> — CSV
// parsing + preview runs in the browser before the server is
// consulted. Capacity gauge driven by branch.studentLimitInfo.
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { gateBranchAccess } from "@/lib/branch-gate";
import { ImportWizard } from "@/components/branch/students/import-wizard";

export default async function BranchStudentImportPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  await gateBranchAccess(branchId, "manage_students");

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Bulk Import Students
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload a CSV file with student data to add multiple students at
            once.
          </p>
        </div>
        <Link
          href={`/b/${branchId}/students`}
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to students
        </Link>
      </header>
      <ImportWizard branchId={branchId} />
    </div>
  );
}
