// Single-student print page. The shell-less /print route renders only
// the result card so window.print() picks up exactly the layout.
import { gateBranchAccess } from "@/lib/branch-gate";
import { SingleResultCardPrint } from "@/components/branch/exams/single-result-card-print";

export default async function SingleResultCardPrintPage({
  params,
}: {
  params: Promise<{
    branchId: string;
    examId: string;
    studentId: string;
  }>;
}) {
  const { branchId, examId, studentId } = await params;
  await gateBranchAccess(branchId, "view_exams");
  return (
    <SingleResultCardPrint
      branchId={branchId}
      examId={examId}
      studentId={studentId}
    />
  );
}
