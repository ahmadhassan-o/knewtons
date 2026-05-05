// Recent payments list across the branch. Lightweight — the heavier
// reporting view lives in the Reports tab.
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Wallet } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  cheque: "Cheque",
  bank_transfer: "Bank transfer",
  online_kuickpay: "Online (KuickPay)",
  card: "Card",
  other: "Other",
};

export function PaymentsTab({
  branchId,
  canManage: _canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const recentQuery = trpc.payment.listRecent.useQuery({
    branchId,
    limit: 100,
  });
  const rows = recentQuery.data ?? [];

  return (
    <>
      <header className="flex items-end justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Recent payments
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {recentQuery.isLoading
              ? "Loading…"
              : `Showing the latest ${rows.length} payment${
                  rows.length === 1 ? "" : "s"
                }.`}
          </p>
        </div>
      </header>

      <div className="mt-5">
        {recentQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
              <Wallet className="size-5" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-foreground">
              No payments yet
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Record one from a voucher&apos;s detail page.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Voucher #</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Received by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow
                    key={r.payment.id}
                    className={cn(
                      "transition-colors hover:bg-primary-50/40",
                      r.payment.isReversed && "opacity-60",
                    )}
                  >
                    <TableCell className="text-muted-foreground">
                      {format(
                        new Date(r.payment.paymentDate as unknown as string),
                        "PP",
                      )}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/b/${branchId}/fees/vouchers/${r.voucher.id}`}
                        className="font-mono text-[12px] font-medium text-foreground hover:text-primary-700 hover:underline"
                      >
                        {r.voucher.voucherNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {r.student.firstName} {r.student.lastName}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {METHOD_LABELS[r.payment.method] ?? r.payment.method}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.payment.referenceNumber ?? "—"}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        r.payment.isReversed &&
                          "line-through text-muted-foreground",
                      )}
                    >
                      {formatPKR(r.payment.amount)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.receivedBy?.name ?? "—"}
                      {r.payment.isReversed && (
                        <span className="ml-2 rounded-full bg-danger-bg px-2 py-0.5 text-[10px] font-medium text-danger-fg">
                          Reversed
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </>
  );
}
