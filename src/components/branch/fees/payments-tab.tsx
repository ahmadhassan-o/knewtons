// Recent payments list + summary across the branch. Filter by method;
// reversed payments shown but visually muted. Click voucher # to drill
// into the voucher detail.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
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

type Method =
  | "all"
  | "cash"
  | "cheque"
  | "bank_transfer"
  | "online_kuickpay"
  | "card"
  | "other";

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  cheque: "Cheque",
  bank_transfer: "Bank transfer",
  online_kuickpay: "Online (KuickPay)",
  card: "Card",
  other: "Other",
};

const METHOD_OPTIONS: { value: Method; label: string }[] = [
  { value: "all", label: "All methods" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "online_kuickpay", label: "Online (KuickPay)" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

export function PaymentsTab({
  branchId,
  canManage: _canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();

  const method = (params.get("method") ?? "all") as Method;

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const recentQuery = trpc.payment.listRecent.useQuery({
    branchId,
    limit: 200,
  });
  const allRows = recentQuery.data ?? [];

  const filtered = React.useMemo(() => {
    if (method === "all") return allRows;
    return allRows.filter((r) => r.payment.method === method);
  }, [allRows, method]);

  // Stats — totals over the visible (filtered) set, excluding reversals.
  const stats = React.useMemo(() => {
    let total = 0;
    let count = 0;
    let reversedTotal = 0;
    let reversedCount = 0;
    const todayIso = new Date().toISOString().slice(0, 10);
    let today = 0;
    for (const r of filtered) {
      const amt = Number(r.payment.amount);
      if (r.payment.isReversed) {
        reversedTotal += amt;
        reversedCount += 1;
        continue;
      }
      total += amt;
      count += 1;
      if ((r.payment.paymentDate as unknown as string) === todayIso) {
        today += amt;
      }
    }
    return { total, count, reversedTotal, reversedCount, today };
  }, [filtered]);

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Recent payments
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {recentQuery.isLoading
              ? "Loading…"
              : `${stats.count} payment${
                  stats.count === 1 ? "" : "s"
                } · ${formatPKR(stats.total)} received`}
          </p>
        </div>
      </header>

      <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Today" value={formatPKR(stats.today)} />
        <Stat label="Visible total" value={formatPKR(stats.total)} />
        <Stat
          label="Reversed"
          value={`${stats.reversedCount} · ${formatPKR(stats.reversedTotal)}`}
        />
        <Stat label="Records shown" value={String(filtered.length)} />
      </section>

      <section className="mt-5 grid gap-2 rounded-xl border border-border-soft bg-card p-3 sm:grid-cols-[minmax(160px,200px)_auto]">
        <select
          value={method}
          onChange={(e) =>
            setParam("method", e.target.value === "all" ? null : e.target.value)
          }
          className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          {METHOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </section>

      <div className="mt-5">
        {recentQuery.isLoading ? (
          <div className="grid gap-2">
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-100 text-primary-700">
              <Wallet className="size-5" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-foreground">
              {method === "all"
                ? "No payments yet"
                : "No payments in this method"}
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
                {filtered.map((r) => (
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
                      {r.payment.bankName && (
                        <span className="ml-1 text-[11px] text-muted-foreground/80">
                          ({r.payment.bankName})
                        </span>
                      )}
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border-soft bg-card px-4 py-3 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <div className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </div>
      <p className="mt-1 font-heading text-lg font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}
