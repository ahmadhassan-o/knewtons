// CSV bulk-import wizard. Server vets manage_students; the wizard itself
// is a client component owning the upload → map → preview → commit flow.
import Link from "next/link";
import { gateBranchAccess } from "@/lib/branch-gate";
import { StudentImportWizard } from "@/components/branch/people/student-import-wizard";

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
            Import students from CSV
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload a CSV, map columns, preview, and bulk-create student records
            with their guardians.
          </p>
        </div>
        <Link
          href={`/b/${branchId}/people/students`}
          className="text-sm font-medium text-primary-700 hover:text-primary-800"
        >
          Cancel
        </Link>
      </header>
      <StudentImportWizard branchId={branchId} />
    </div>
  );
}
