// Admission form. Single page, multi-section. Server component vets the
// permission (manage_students) and the branch belongs to the user's
// institution; the form itself is a client component.
import Link from "next/link";
import { gateBranchAccess } from "@/lib/branch-gate";
import { StudentAdmissionForm } from "@/components/branch/people/student-admission-form";

export default async function BranchStudentAdmissionPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  await gateBranchAccess(branchId, "manage_students");

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Add student
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enroll a new student in this branch.
          </p>
        </div>
        <Link
          href={`/b/${branchId}/people/students`}
          className="text-sm font-medium text-primary-700 hover:text-primary-800"
        >
          Cancel
        </Link>
      </header>
      <StudentAdmissionForm branchId={branchId} />
    </div>
  );
}
