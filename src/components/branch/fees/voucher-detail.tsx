// Voucher detail page body. Header with voucher metadata + action
// buttons (Print / Record Payment / Cancel / Regenerate) and three
// sections below: student card, voucher info, line items, payments.
"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { format } from "date-fns";
import {
  ArrowLeft,
  ChevronRight,
  Printer,
  Wallet,
  XCircle,
  RotateCcw,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RecordPaymentDialog } from "./record-payment-dialog";

type VoucherStatus =
  | "draft"
  | "issued"
  | "paid"
  | "partially_paid"
  | "overdue"
  | "cancelled";

type InstallmentStatus = "unpaid" | "paid" | "overdue" | "cancelled";

const INSTALLMENT_PILL: Record<
  InstallmentStatus,
  { label: string; className: string }
> = {
  unpaid: {
    label: "Unpaid",
    className: "bg-info-bg text-info-fg ring-info/20",
  },
  paid: {
    label: "Paid",
    className: "bg-success-bg text-success-fg ring-success/20",
  },
  overdue: {
    label: "Overdue",
    className: "bg-danger-bg text-danger-fg ring-danger/20",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-background-subtle text-muted-foreground ring-border-soft",
  },
};

const STATUS_PILL: Record<VoucherStatus, { label: string; className: string }> = {
  draft: {
    label: "Draft",
    className: "bg-background-subtle text-muted-foreground ring-border-soft",
  },
  issued: {
    label: "Issued",
    className: "bg-info-bg text-info-fg ring-info/20",
  },
  paid: {
    label: "Paid",
    className: "bg-success-bg text-success-fg ring-success/20",
  },
  partially_paid: {
    label: "Partial",
    className: "bg-warning-bg text-warning-fg ring-warning/20",
  },
  overdue: {
    label: "Overdue",
    className: "bg-danger-bg text-danger-fg ring-danger/20",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-background-subtle text-muted-foreground ring-border-soft",
  },
};

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  cheque: "Cheque",
  bank_transfer: "Bank transfer",
  online_kuickpay: "Online (KuickPay)",
  card: "Card",
  other: "Other",
};

export function VoucherDetail({
  branchId,
  voucherId,
  canManage,
}: {
  branchId: string;
  voucherId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const utils = trpc.useUtils();

  const detailQuery = trpc.voucher.getById.useQuery({ id: voucherId });
  const cancel = trpc.voucher.cancel.useMutation();
  const regenerate = trpc.voucher.regenerate.useMutation();
  const reverse = trpc.payment.reverse.useMutation();

  // Auto-open record-payment dialog when navigated with ?action=record-payment
  const wantsRecordPayment = params.get("action") === "record-payment";

  const [recordPaymentOpen, setRecordPaymentOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");
  const [regenerateOpen, setRegenerateOpen] = React.useState(false);
  const [reverseTarget, setReverseTarget] = React.useState<{
    id: string;
    amount: string;
  } | null>(null);
  const [reverseReason, setReverseReason] = React.useState("");
  // When the user clicks "Record payment" on a specific installment row
  // we open the same dialog but pinned to that installment id.
  const [installmentTarget, setInstallmentTarget] = React.useState<{
    id: string;
    outstanding: number;
  } | null>(null);

  React.useEffect(() => {
    if (wantsRecordPayment && detailQuery.data && canManage) {
      setRecordPaymentOpen(true);
      const next = new URLSearchParams(params.toString());
      next.delete("action");
      router.replace(
        next.toString() ? `${pathname}?${next.toString()}` : pathname,
        { scroll: false },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsRecordPayment, detailQuery.data, canManage]);

  if (detailQuery.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  if (!detailQuery.data) {
    return (
      <div className="rounded-2xl border border-dashed border-border-soft bg-card px-6 py-14 text-center">
        <h2 className="text-base font-semibold text-foreground">
          Voucher not found
        </h2>
        <Button asChild variant="ghost" className="mt-3">
          <Link href={`/b/${branchId}/fees?tab=vouchers`}>
            <ArrowLeft className="size-4" /> Back to vouchers
          </Link>
        </Button>
      </div>
    );
  }

  const data = detailQuery.data;
  const v = data.voucher;
  const student = data.student?.student;
  const status = v.status as VoucherStatus;
  const statusMeta = STATUS_PILL[status];

  const outstanding = Math.max(
    0,
    Number(v.payableAmount) - Number(v.paidAmount),
  );

  const installments = data.installments ?? [];
  const hasInstallments = installments.length > 0;

  async function handleCancel() {
    if (!cancelReason.trim()) {
      toast.error("Reason is required.");
      return;
    }
    try {
      await cancel.mutateAsync({ id: voucherId, reason: cancelReason });
      toast.success("Voucher cancelled.");
      setCancelOpen(false);
      setCancelReason("");
      await utils.voucher.getById.invalidate({ id: voucherId });
      await utils.voucher.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Cancel failed");
    }
  }

  async function handleRegenerate() {
    try {
      const newVoucher = await regenerate.mutateAsync({ id: voucherId });
      toast.success("Voucher regenerated.");
      setRegenerateOpen(false);
      await utils.voucher.list.invalidate();
      router.push(`/b/${branchId}/fees/vouchers/${newVoucher.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Regenerate failed");
    }
  }

  async function handleReverse() {
    if (!reverseTarget) return;
    if (!reverseReason.trim()) {
      toast.error("Reason is required.");
      return;
    }
    try {
      await reverse.mutateAsync({
        paymentId: reverseTarget.id,
        reason: reverseReason,
      });
      toast.success("Payment reversed.");
      setReverseTarget(null);
      setReverseReason("");
      await utils.voucher.getById.invalidate({ id: voucherId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reverse failed");
    }
  }

  return (
    <div>
      <div className="mb-3">
        <Link
          href={`/b/${branchId}/fees?tab=vouchers`}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary-700"
        >
          <ArrowLeft className="size-3.5" />
          Vouchers
          <ChevronRight className="size-3 opacity-60" />
          <span className="font-mono">{v.voucherNumber}</span>
        </Link>
      </div>

      <header className="grid gap-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-[1fr_auto] sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              {v.voucherNumber}
            </h1>
            <span
              className={cn(
                "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
                statusMeta.className,
              )}
            >
              {statusMeta.label}
            </span>
            <span className="rounded bg-background-subtle px-1.5 py-0.5 text-[11px] text-muted-foreground">
              Cycle: {v.cycle}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Issued{" "}
            {format(new Date(v.issueDate as unknown as string), "PP")}
            {" · "}Due{" "}
            {format(new Date(v.dueDate as unknown as string), "PP")}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Stat label="Total" value={formatPKR(v.totalAmount)} />
            <Stat
              label="Paid"
              value={formatPKR(v.paidAmount)}
              tone="success"
            />
            <Stat
              label="Outstanding"
              value={formatPKR(outstanding)}
              tone={outstanding > 0 ? "warning" : "success"}
            />
          </div>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
            <Button asChild variant="ghost" size="sm">
              <Link
                href={`/b/${branchId}/fees/vouchers/${voucherId}/print`}
                target="_blank"
              >
                <Printer className="size-4" /> Print
              </Link>
            </Button>
            {status !== "cancelled" &&
              status !== "paid" &&
              !hasInstallments && (
                <Button
                  variant="action"
                  size="sm"
                  onClick={() => setRecordPaymentOpen(true)}
                >
                  <Wallet className="size-4" /> Record payment
                </Button>
              )}
            {status !== "cancelled" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRegenerateOpen(true)}
              >
                <RotateCcw className="size-4" /> Regenerate
              </Button>
            )}
            {status !== "cancelled" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCancelOpen(true)}
              >
                <XCircle className="size-4" /> Cancel
              </Button>
            )}
          </div>
        )}
      </header>

      <section className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card title="Student">
          {student ? (
            <>
              <Row
                label="Name"
                value={
                  <Link
                    href={`/b/${branchId}/students/${student.id}`}
                    className="font-medium text-foreground hover:text-primary-700 hover:underline"
                  >
                    {student.firstName} {student.lastName}
                  </Link>
                }
              />
              <Row label="GR number" value={student.grNumber} mono />
              <Row
                label="Class · Section"
                value={
                  data.student?.class?.name && data.student?.section?.name
                    ? `${data.student.class.name} · ${data.student.section.name}`
                    : "—"
                }
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Student record missing.
            </p>
          )}
        </Card>

        <Card title="Voucher info">
          <Row label="Cycle" value={v.cycle} />
          <Row
            label="Issue date"
            value={format(new Date(v.issueDate as unknown as string), "PP")}
          />
          <Row
            label="Due date"
            value={format(new Date(v.dueDate as unknown as string), "PP")}
          />
          <Row label="KuickPay ID" value={v.kuickpayId ?? "—"} mono />
          {v.cancelledAt && (
            <Row
              label="Cancelled"
              value={
                <div>
                  <div>
                    {format(
                      new Date(v.cancelledAt as unknown as string),
                      "PPp",
                    )}
                  </div>
                  {v.cancellationReason && (
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {v.cancellationReason}
                    </div>
                  )}
                </div>
              }
            />
          )}
        </Card>
      </section>

      <section className="mt-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <h3 className="mb-3 text-sm font-semibold text-foreground">
          Line items
        </h3>
        <div className="overflow-hidden rounded-lg border border-border-soft">
          <table className="w-full text-sm">
            <thead className="bg-background-subtle text-left text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2 text-right">Concession</th>
                <th className="px-3 py-2 text-right">Line total</th>
              </tr>
            </thead>
            <tbody>
              {data.lines.map((row) => (
                <tr
                  key={row.line.id}
                  className="border-t border-border-soft"
                >
                  <td className="px-3 py-2 font-medium text-foreground">
                    {row.category.name}
                    <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                      {row.category.code}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {row.line.description}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPKR(row.line.amount)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatPKR(row.line.concessionAmount)}
                  </td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums">
                    {formatPKR(
                      Number(row.line.amount) -
                        Number(row.line.concessionAmount),
                    )}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-border-soft bg-background-subtle/40 font-medium">
                <td className="px-3 py-2" colSpan={2}>
                  Subtotal
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatPKR(v.totalAmount)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatPKR(v.concessionAmount)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatPKR(
                    Number(v.totalAmount) - Number(v.concessionAmount),
                  )}
                </td>
              </tr>
              <tr className="bg-background-subtle/40">
                <td className="px-3 py-2 text-muted-foreground" colSpan={4}>
                  Fine
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatPKR(v.fineAmount)}
                </td>
              </tr>
              <tr className="border-t-2 border-border-soft bg-primary-50/40 text-base font-semibold">
                <td className="px-3 py-2.5 text-foreground" colSpan={4}>
                  Payable
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-primary-700">
                  {formatPKR(v.payableAmount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {hasInstallments && (
        <section className="mt-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
          <header className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Installment plan
              </h3>
              <p className="text-xs text-muted-foreground">
                {v.planType === "custom" ? "Custom" : v.planType} ·{" "}
                {installments.length} installments · KuickPay PSID per row
              </p>
            </div>
            <Link
              href={`/b/${branchId}/fees/vouchers/${voucherId}/print`}
              target="_blank"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline"
            >
              <Printer className="size-3.5" />
              Print all copies
            </Link>
          </header>
          <ul className="grid gap-2">
            {installments.map((inst) => {
              const istatus = inst.status as InstallmentStatus;
              const meta = INSTALLMENT_PILL[istatus];
              const due = new Date(inst.dueDate as unknown as string);
              const instOut = Math.max(
                0,
                Number(inst.amount) - Number(inst.paidAmount),
              );
              return (
                <li
                  key={inst.id}
                  className="grid gap-2 rounded-xl border border-border-soft bg-card px-3 py-2.5 sm:grid-cols-[40px_1fr_auto_auto] sm:items-center"
                >
                  <span className="font-mono text-[12px] font-semibold text-muted-foreground">
                    #{inst.installmentNo}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset",
                          meta.className,
                        )}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Due {format(due, "PP")}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-tertiary-foreground">
                      {inst.kuickpayPsid ?? "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium tabular-nums text-foreground">
                      {formatPKR(inst.amount)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Paid {formatPKR(inst.paidAmount)}
                    </p>
                  </div>
                  {canManage &&
                  istatus !== "paid" &&
                  istatus !== "cancelled" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="self-stretch sm:self-center"
                      onClick={() =>
                        setInstallmentTarget({
                          id: inst.id,
                          outstanding: instOut,
                        })
                      }
                    >
                      <Wallet className="size-4" />
                      Record payment
                    </Button>
                  ) : (
                    <span aria-hidden />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <h3 className="mb-3 text-sm font-semibold text-foreground">
          Payments
        </h3>
        {data.payments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle/30 px-4 py-6 text-center text-sm text-muted-foreground">
            No payments recorded.
          </p>
        ) : (
          <ul className="grid gap-2">
            {data.payments.map((p) => (
              <li
                key={p.id}
                className={cn(
                  "flex flex-col gap-2 rounded-lg border border-border-soft bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between",
                  p.isReversed && "opacity-60",
                )}
              >
                <div className="flex flex-col gap-0.5">
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      p.isReversed && "text-muted-foreground line-through",
                    )}
                  >
                    {formatPKR(p.amount)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(p.paymentDate as unknown as string), "PP")}
                    {" · "}
                    {METHOD_LABELS[p.method] ?? p.method}
                    {p.referenceNumber ? ` · Ref ${p.referenceNumber}` : ""}
                    {p.bankName ? ` · ${p.bankName}` : ""}
                  </span>
                  {p.notes && (
                    <span className="text-xs text-muted-foreground">
                      Note: {p.notes}
                    </span>
                  )}
                  {p.isReversed && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-danger-fg">
                      <AlertTriangle className="size-3" />
                      Reversed{" "}
                      {p.reversedAt
                        ? format(
                            new Date(p.reversedAt as unknown as string),
                            "PP",
                          )
                        : ""}
                      {p.reversalReason ? ` — ${p.reversalReason}` : ""}
                    </span>
                  )}
                </div>
                {canManage && !p.isReversed && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setReverseTarget({ id: p.id, amount: p.amount })
                    }
                  >
                    Reverse
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {v.notes && (
        <section className="mt-4 rounded-2xl border border-border-soft bg-card p-5 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
          <h3 className="mb-2 text-sm font-semibold text-foreground">
            Notes
          </h3>
          <p className="whitespace-pre-line text-sm text-foreground">
            {v.notes}
          </p>
        </section>
      )}

      {canManage && (
        <>
          <RecordPaymentDialog
            open={recordPaymentOpen}
            onOpenChange={setRecordPaymentOpen}
            voucherId={voucherId}
            outstanding={outstanding}
            onRecorded={() => utils.voucher.getById.invalidate({ id: voucherId })}
          />
          {installmentTarget && (
            <RecordPaymentDialog
              open={!!installmentTarget}
              onOpenChange={(o) => {
                if (!o) setInstallmentTarget(null);
              }}
              voucherId={voucherId}
              installmentId={installmentTarget.id}
              outstanding={installmentTarget.outstanding}
              onRecorded={() =>
                utils.voucher.getById.invalidate({ id: voucherId })
              }
            />
          )}
        </>
      )}

      {/* Cancel dialog */}
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel voucher?</AlertDialogTitle>
            <AlertDialogDescription>
              Voucher status flips to cancelled. The audit trail is kept.
              Refused if any non-reversed payments exist.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={3}
            placeholder="Reason for cancellation"
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancel.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              disabled={cancel.isPending || !cancelReason.trim()}
              onClick={handleCancel}
            >
              {cancel.isPending && <Loader2 className="size-4 animate-spin" />}
              Cancel voucher
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Regenerate dialog */}
      <AlertDialog open={regenerateOpen} onOpenChange={setRegenerateOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate voucher?</AlertDialogTitle>
            <AlertDialogDescription>
              The current voucher is cancelled and a fresh one is created
              with the latest fee structure. Refused if any non-reversed
              payments exist.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={regenerate.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={regenerate.isPending}
              onClick={handleRegenerate}
            >
              {regenerate.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Regenerate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reverse payment dialog */}
      <AlertDialog
        open={!!reverseTarget}
        onOpenChange={(o) => {
          if (!o) {
            setReverseTarget(null);
            setReverseReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Reverse {reverseTarget ? formatPKR(reverseTarget.amount) : ""}{" "}
              payment?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The payment row stays in the audit log; voucher status will
              recalculate. Provide a reason.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <textarea
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            rows={3}
            placeholder="e.g. Cheque bounced, wrong voucher, etc."
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reverse.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              disabled={reverse.isPending || !reverseReason.trim()}
              onClick={handleReverse}
            >
              {reverse.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Reverse
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="border-b border-border-soft px-4 py-2.5">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </header>
      <div className="grid gap-2 px-4 py-3 text-sm">{children}</div>
    </section>
  );
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3">
      <span className="text-xs uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </span>
      <span className={cn("text-foreground", mono && "font-mono text-[12px]")}>
        {value || "—"}
      </span>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "success" | "warning";
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border-soft bg-card px-3 py-2",
        tone === "success" && "border-success/30 bg-success-bg/30",
        tone === "warning" && "border-warning/30 bg-warning-bg/30",
      )}
    >
      <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </span>
      <p className="font-heading text-lg font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}
