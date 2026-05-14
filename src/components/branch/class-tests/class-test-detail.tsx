// Class test detail / record-marks screen. The full implementation
// (mark grid + bulk save) lands in stage 5.
"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

export function ClassTestDetail({
  branchId,
  testId,
  canManage,
}: {
  branchId: string;
  testId: string;
  canManage: boolean;
}) {
  const q = trpc.classTest.byId.useQuery({ id: testId });
  void canManage;

  if (q.isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (!q.data) {
    return (
      <div className="text-sm text-muted-foreground">Test not found.</div>
    );
  }
  return (
    <div>
      <Button variant="ghost" size="sm" asChild>
        <Link href={`/b/${branchId}/tests`}>
          <ArrowLeft className="size-4" /> All tests
        </Link>
      </Button>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
        {q.data.test.name}
      </h1>
      <p className="text-sm text-muted-foreground">
        Mark-entry UI lands in stage 5.
      </p>
    </div>
  );
}
