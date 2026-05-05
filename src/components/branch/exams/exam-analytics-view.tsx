// Analytics tab — placeholder until Phase D stage 4 lands.
"use client";
import { BarChart3 } from "lucide-react";

export function ExamAnalyticsView({
  branchId,
  examId,
  examSubjects,
  isPublished,
}: {
  branchId: string;
  examId: string;
  examSubjects: unknown[];
  isPublished: boolean;
}) {
  void branchId;
  void examId;
  void examSubjects;
  void isPublished;
  return (
    <div className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
      <BarChart3 className="mx-auto size-8 text-tertiary-foreground" />
      <h2 className="mt-3 text-base font-semibold text-foreground">
        Analytics coming up
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Class summary, subject pass %, grade distribution, and at-risk
        students ship in the next stage.
      </p>
    </div>
  );
}
