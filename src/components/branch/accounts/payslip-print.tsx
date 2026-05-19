// Printable salary payslip. Uses componentsSnapshot from the payslip
// row so the layout never shifts when the underlying structure later
// changes — historic payslips remain stable. A4 + 1cm margins +
// screen-only chrome hidden by @media print, matching the voucher
// print pattern.
"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { formatPKR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { SalaryPayment } from "@/db/schema/accounts";
import type { Staff } from "@/db/schema/people";
import type { Branch } from "@/db/schema/branches";
import type { Institution } from "@/db/schema/institutions";

export function PayslipPrint({
  branchId,
  payslip,
  staff,
  branch,
  institution,
}: {
  branchId: string;
  payslip: SalaryPayment;
  staff: Staff;
  branch: Branch;
  institution: Institution;
}) {
  function handlePrint() {
    window.print();
  }

  const snapshot = (payslip.componentsSnapshot ?? []) as {
    kind: "allowance" | "deduction";
    label: string;
    amount: string;
  }[];
  const allowances = snapshot.filter((c) => c.kind === "allowance");
  const deductions = snapshot.filter((c) => c.kind === "deduction");

  return (
    <div className="payslip-print-root mx-auto max-w-3xl p-4 print:p-0">
      <div className="screen-only mb-4 flex items-center justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/b/${branchId}/accounts/salaries`}>
            <ArrowLeft className="size-4" /> Back to payroll
          </Link>
        </Button>
        <Button variant="action" size="sm" onClick={handlePrint}>
          <Printer className="size-4" /> Print payslip
        </Button>
      </div>

      <article className="payslip-copy border border-gray-300 bg-white p-6 text-sm text-gray-900">
        {/* Header */}
        <header className="flex items-start justify-between gap-4 border-b border-gray-300 pb-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              {institution.name}
            </h1>
            <p className="text-xs text-gray-600">{branch.name}</p>
            {branch.address && (
              <p className="text-xs text-gray-600">{branch.address}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Salary slip
            </p>
            <p className="text-lg font-bold tabular-nums">{payslip.payMonth}</p>
            <p
              className={
                payslip.status === "paid"
                  ? "mt-1 inline-block rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800"
                  : "mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800"
              }
            >
              {payslip.status === "paid" ? "Paid" : "Unpaid"}
            </p>
          </div>
        </header>

        {/* Staff details */}
        <section className="mt-4 grid grid-cols-2 gap-2 text-xs">
          <Detail label="Employee" value={`${staff.firstName} ${staff.lastName}`} />
          <Detail label="Staff ID" value={staff.staffIdNumber} />
          <Detail label="Designation" value={staff.designation} />
          <Detail label="Department" value={staff.department ?? "—"} />
          <Detail
            label="CNIC"
            value={staff.cnic ?? "—"}
          />
          <Detail
            label="Joining date"
            value={staff.joiningDate ?? "—"}
          />
        </section>

        {/* Earnings + Deductions */}
        <section className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded border border-gray-200">
            <h3 className="border-b border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gray-700">
              Earnings
            </h3>
            <ul className="divide-y divide-gray-100">
              <Row label="Basic salary" value={payslip.basicSalary} />
              {allowances.map((c, i) => (
                <Row key={`a-${i}`} label={c.label} value={c.amount} />
              ))}
              <Row
                label="Total earnings"
                value={(
                  Number(payslip.basicSalary) + Number(payslip.allowancesTotal)
                ).toFixed(2)}
                bold
              />
            </ul>
          </div>
          <div className="rounded border border-gray-200">
            <h3 className="border-b border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gray-700">
              Deductions
            </h3>
            <ul className="divide-y divide-gray-100">
              {deductions.map((c, i) => (
                <Row key={`d-${i}`} label={c.label} value={c.amount} />
              ))}
              {Number(payslip.advanceDeduction) > 0 && (
                <Row
                  label="Advance recovery"
                  value={payslip.advanceDeduction}
                />
              )}
              {Number(payslip.attendanceDeduction) > 0 && (
                <Row
                  label="Attendance"
                  value={payslip.attendanceDeduction}
                />
              )}
              <Row
                label="Total deductions"
                value={(
                  Number(payslip.deductionsTotal) +
                  Number(payslip.advanceDeduction) +
                  Number(payslip.attendanceDeduction)
                ).toFixed(2)}
                bold
              />
            </ul>
          </div>
        </section>

        {/* Net pay */}
        <section className="mt-5 flex items-center justify-between rounded border border-gray-400 bg-gray-50 px-4 py-3">
          <span className="text-sm font-bold uppercase tracking-wider text-gray-700">
            Net pay
          </span>
          <span className="text-xl font-bold tabular-nums">
            {formatPKR(payslip.netPay)}
          </span>
        </section>

        {/* Payment metadata */}
        {payslip.status === "paid" && (
          <section className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
            <Detail
              label="Paid on"
              value={
                payslip.paidAt
                  ? new Date(payslip.paidAt).toISOString().slice(0, 10)
                  : "—"
              }
            />
            <Detail
              label="Method"
              value={payslip.paidMethod ?? "—"}
            />
          </section>
        )}
        {payslip.notes && (
          <p className="mt-3 text-xs italic text-gray-600">
            Note: {payslip.notes}
          </p>
        )}

        {/* Signatures */}
        <section className="mt-10 grid grid-cols-2 gap-12 text-xs">
          <SignatureLine label="Employee signature" />
          <SignatureLine label="Authorised signatory" />
        </section>

        <p className="mt-6 text-center text-[10px] text-gray-500">
          This is a computer-generated payslip. Generated{" "}
          {new Date(payslip.updatedAt).toISOString().slice(0, 10)}.
        </p>
      </article>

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
          .payslip-copy {
            border: 1px solid #d1d5db !important;
          }
        }
      `}</style>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <span className="w-28 shrink-0 text-gray-500">{label}:</span>
      <span className="text-gray-900">{value}</span>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <li
      className={
        bold
          ? "flex items-center justify-between bg-gray-50 px-3 py-1.5 text-xs font-bold"
          : "flex items-center justify-between px-3 py-1.5 text-xs"
      }
    >
      <span>{label}</span>
      <span className="tabular-nums">{formatPKR(value)}</span>
    </li>
  );
}

function SignatureLine({ label }: { label: string }) {
  return (
    <div>
      <div className="h-12 border-b border-gray-400" />
      <p className="mt-1 text-center text-[10px] uppercase tracking-wider text-gray-600">
        {label}
      </p>
    </div>
  );
}
