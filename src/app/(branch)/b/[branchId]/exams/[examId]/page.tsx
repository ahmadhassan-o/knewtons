// Exam detail page. Sub-tabs for Setup / Marks / Results / Analytics.
import { gateBranchAccess } from "@/lib/branch-gate";
import { hasPermission } from "@/lib/permissions";
import { ExamDetail } from "@/components/branch/exams/exam-detail";

type Props = {
  params: Promise<{ branchId: string; examId: string }>;
  searchParams: Promise<{ subtab?: string }>;
};

export default async function ExamDetailPage({
  params,
  searchParams,
}: Props) {
  const { branchId, examId } = await params;
  const { subtab } = await searchParams;
  const { role } = await gateBranchAccess(branchId, "view_exams");

  return (
    <ExamDetail
      branchId={branchId}
      examId={examId}
      initialSubtab={subtab ?? "setup"}
      canManage={hasPermission(role, "manage_exams")}
    />
  );
}
