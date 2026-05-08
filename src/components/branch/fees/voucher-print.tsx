// Client wrapper for the 3-copy voucher print layout. Server hands us
// fully-resolved data; this component renders Bank / School / Parent
// copies and exposes Print + Back buttons (hidden when printing).
"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ArrowLeft, Printer, Download } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type {
  Voucher,
  VoucherLine,
  FeeInstallment,
} from "@/db/schema/vouchers";
import type { FeeCategory } from "@/db/schema/fees";
import type { Branch } from "@/db/schema/branches";
import type { Institution } from "@/db/schema/institutions";
import type { Student } from "@/db/schema/people";

type CopyKind = "bank" | "school" | "parent";

const COPY_LABELS: Record<CopyKind, string> = {
  bank: "Bank Copy",
  school: "School Copy",
  parent: "Parent Copy",
};

const COPY_INSTRUCTIONS: Record<CopyKind, string> = {
  bank:
    "Pay at any branch of the partner bank or via designated payment channels. Quote the voucher number when paying.",
  school: "Submit at the school office or pay via KuickPay.",
  parent: "Keep this copy for your records.",
};

export function VoucherPrint({
  branchId,
  voucher,
  branch,
  institution,
  student,
  className,
  sectionName,
  fatherName,
  lines,
  installments = [],
  focusedInstallmentId = null,
}: {
  branchId: string;
  voucher: Voucher;
  branch: Branch;
  institution: Institution;
  student: Student | null;
  className: string | null;
  sectionName: string | null;
  fatherName: string | null;
  lines: { line: VoucherLine; category: FeeCategory }[];
  installments?: FeeInstallment[];
  focusedInstallmentId?: string | null;
}) {
  // School + college full-pay vouchers have no installments; render
  // a single 3-copy slip exactly as before. College installment-plan
  // vouchers render one 3-copy slip per installment, or the single
  // requested installment when ?installment=<id> was passed.
  const installmentsToRender = focusedInstallmentId
    ? installments.filter((i) => i.id === focusedInstallmentId)
    : installments;
  function handlePrint() {
    window.print();
  }

  function handleDownloadPdf() {
    toast.info("Use 'Save as PDF' in the print dialog.");
    window.print();
  }

  return (
    <div className="voucher-print-root">
      {/* Screen-only chrome: Back / Print / Download buttons */}
      <div className="screen-only mb-4 flex items-center justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/b/${branchId}/fees/vouchers/${voucher.id}`}>
            <ArrowLeft className="size-4" /> Back to voucher
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={handleDownloadPdf}>
            <Download className="size-4" /> Download PDF
          </Button>
          <Button variant="action" size="sm" onClick={handlePrint}>
            <Printer className="size-4" /> Print
          </Button>
        </div>
      </div>

      <div className="voucher-copies">
        {installmentsToRender.length === 0
          ? (["bank", "school", "parent"] as const).map((kind) => (
              <VoucherCopy
                key={kind}
                kind={kind}
                voucher={voucher}
                branch={branch}
                institution={institution}
                student={student}
                className={className}
                sectionName={sectionName}
                fatherName={fatherName}
                lines={lines}
              />
            ))
          : installmentsToRender.flatMap((inst) =>
              (["bank", "school", "parent"] as const).map((kind) => (
                <VoucherCopy
                  key={`${inst.id}-${kind}`}
                  kind={kind}
                  voucher={voucher}
                  branch={branch}
                  institution={institution}
                  student={student}
                  className={className}
                  sectionName={sectionName}
                  fatherName={fatherName}
                  lines={lines}
                  installment={{
                    no: inst.installmentNo,
                    of: voucher.totalInstallments,
                    amount: Number(inst.amount),
                    dueDate: new Date(inst.dueDate as unknown as string),
                    psid: inst.kuickpayPsid,
                  }}
                />
              )),
            )}
      </div>

      {/* Inline print stylesheet — A4, 1cm margins, page-break per copy. */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4;
            margin: 1cm;
          }
          html,
          body {
            background: white !important;
          }
          .screen-only {
            display: none !important;
          }
          .voucher-copy {
            page-break-after: always;
            break-after: page;
          }
          .voucher-copy:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>
    </div>
  );
}

function VoucherCopy({
  kind,
  voucher,
  branch,
  institution,
  student,
  className,
  sectionName,
  fatherName,
  lines,
  installment,
}: {
  kind: CopyKind;
  voucher: Voucher;
  branch: Branch;
  institution: Institution;
  student: Student | null;
  className: string | null;
  sectionName: string | null;
  fatherName: string | null;
  lines: { line: VoucherLine; category: FeeCategory }[];
  installment?: {
    no: number;
    of: number;
    amount: number;
    dueDate: Date;
    psid: string | null;
  };
}) {
  return (
    <article
      className={cn(
        "voucher-copy mx-auto mb-6 max-w-[800px] rounded-2xl border border-border-soft bg-white p-6 shadow-[0_1px_0_rgba(20,26,16,0.03)] print:mb-0 print:rounded-none print:border-2 print:border-black print:shadow-none",
      )}
    >
      <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div className="flex items-start gap-3">
          {institution.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={institution.logoUrl}
              alt=""
              className="size-14 rounded object-contain"
            />
          )}
          <div>
            <p className="font-heading text-lg font-bold text-foreground">
              {institution.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {branch.name}
              {branch.address ? ` · ${branch.address}` : ""}
            </p>
            {(institution.contactPhone || institution.contactEmail) && (
              <p className="text-xs text-muted-foreground">
                {institution.contactPhone ?? ""}
                {institution.contactPhone && institution.contactEmail
                  ? " · "
                  : ""}
                {institution.contactEmail ?? ""}
              </p>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
            {installment
              ? `Installment ${installment.no} of ${installment.of}`
              : "Fee Voucher"}
          </p>
          <span className="mt-1 inline-flex items-center rounded-full bg-primary-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary-700 print:bg-transparent print:ring-1 print:ring-black">
            {COPY_LABELS[kind]}
          </span>
        </div>
      </header>

      <section className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            {installment ? "PSID" : "Voucher #"}
          </p>
          <p className="font-mono text-lg font-semibold text-foreground">
            {installment
              ? (installment.psid ?? voucher.voucherNumber)
              : voucher.voucherNumber}
          </p>
          {installment && (
            <p className="font-mono text-[10px] text-muted-foreground">
              Voucher: {voucher.voucherNumber}
            </p>
          )}
        </div>
        <div className="text-right text-xs">
          <p>
            <span className="text-muted-foreground">Issue date: </span>
            {format(new Date(voucher.issueDate as unknown as string), "PP")}
          </p>
          <p>
            <span className="text-muted-foreground">Due date: </span>
            <strong>
              {format(
                installment
                  ? installment.dueDate
                  : new Date(voucher.dueDate as unknown as string),
                "PP",
              )}
            </strong>
          </p>
          <p>
            <span className="text-muted-foreground">Cycle: </span>
            {voucher.cycle}
          </p>
        </div>
      </section>

      {student && (
        <section className="mt-4 grid gap-2 rounded-lg border border-border-soft bg-background-subtle/40 px-3 py-2 text-sm sm:grid-cols-2 print:bg-transparent">
          <div>
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              Student
            </p>
            <p className="font-medium">
              {student.firstName} {student.lastName}
            </p>
            <p className="text-xs text-muted-foreground">
              GR: <span className="font-mono">{student.grNumber}</span>
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
              Class
            </p>
            <p>
              {className ?? "—"}
              {sectionName ? ` · ${sectionName}` : ""}
            </p>
            {fatherName && (
              <p className="text-xs text-muted-foreground">
                Guardian: {fatherName}
              </p>
            )}
          </div>
        </section>
      )}

      <section className="mt-4">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.1em] text-muted-foreground">
            <tr className="border-b border-black">
              <th className="py-2">Description</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((row) => (
              <tr key={row.line.id} className="border-b border-border-soft">
                <td className="py-2">
                  {row.line.description}
                  <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                    {row.category.code}
                  </span>
                </td>
                <td className="py-2 text-right tabular-nums">
                  {formatPKR(row.line.amount)}
                </td>
              </tr>
            ))}
            <tr className="border-b border-border-soft">
              <td className="py-2 text-muted-foreground">Subtotal</td>
              <td className="py-2 text-right tabular-nums">
                {formatPKR(voucher.totalAmount)}
              </td>
            </tr>
            {Number(voucher.concessionAmount) > 0 && (
              <tr className="border-b border-border-soft">
                <td className="py-2 text-muted-foreground">Concession</td>
                <td className="py-2 text-right tabular-nums text-success-fg">
                  - {formatPKR(voucher.concessionAmount)}
                </td>
              </tr>
            )}
            {Number(voucher.fineAmount) > 0 && (
              <tr className="border-b border-border-soft">
                <td className="py-2 text-muted-foreground">Late fee / fine</td>
                <td className="py-2 text-right tabular-nums text-danger-fg">
                  + {formatPKR(voucher.fineAmount)}
                </td>
              </tr>
            )}
            <tr className="border-t-2 border-black text-base font-semibold">
              <td className="py-3">
                {installment
                  ? `Installment ${installment.no} payable`
                  : "Total payable"}
              </td>
              <td className="py-3 text-right tabular-nums">
                {formatPKR(
                  installment ? installment.amount : voucher.payableAmount,
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="mt-4 rounded-lg border border-border-soft bg-background-subtle/40 px-3 py-2 text-xs print:bg-transparent">
        <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
          Payment instructions
        </p>
        <p className="mt-1 text-foreground">{COPY_INSTRUCTIONS[kind]}</p>
      </section>

      <footer className="mt-4 border-t border-border-soft pt-2 text-[10px] text-muted-foreground">
        Generated by Knewton on{" "}
        {format(new Date(voucher.createdAt as unknown as string), "PPp")}
      </footer>
    </article>
  );
}
