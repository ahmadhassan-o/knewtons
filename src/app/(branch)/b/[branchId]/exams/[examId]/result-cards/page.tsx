// Result cards listing — class+section+filters → grid of student
// preview chips. Each chip links to the single-student print page;
// "Print all" jumps to the bulk-print route with the same filters.
import { gateBranchAccess } from "@/lib/branch-gate";
import { ResultCardsList } from "@/components/branch/exams/result-cards-list";

export default async function ResultCardsPage({
  params,
}: {
  params: Promise<{ branchId: string; examId: string }>;
}) {
  const { branchId, examId } = await params;
  await gateBranchAccess(branchId, "view_exams");
  return <ResultCardsList branchId={branchId} examId={examId} />;
}
