// Bulk-print: many result cards on one page. Uses page-break-after
// between cards so each prints as a separate sheet.
import { gateBranchAccess } from "@/lib/branch-gate";
import { BulkResultCardsPrint } from "@/components/branch/exams/bulk-result-cards-print";

type Props = {
  params: Promise<{ branchId: string; examId: string }>;
  searchParams: Promise<{
    classId?: string;
    sectionId?: string;
    onlyFailed?: string;
    topN?: string;
  }>;
};

export default async function BulkPrintPage({
  params,
  searchParams,
}: Props) {
  const { branchId, examId } = await params;
  const sp = await searchParams;
  await gateBranchAccess(branchId, "view_exams");

  return (
    <BulkResultCardsPrint
      branchId={branchId}
      examId={examId}
      classId={sp.classId ?? ""}
      sectionId={sp.sectionId ?? ""}
      onlyFailed={sp.onlyFailed === "1"}
      topN={sp.topN ? Number(sp.topN) : undefined}
    />
  );
}
