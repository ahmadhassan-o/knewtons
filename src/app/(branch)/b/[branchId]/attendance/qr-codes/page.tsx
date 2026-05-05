// QR codes for attendance scanners. The actual code rendering ships
// with the QR-scanner device integration; for now we surface the
// endpoint + payload format so device vendors can integrate.
import { gateBranchAccess } from "@/lib/branch-gate";
import { ArrowLeft, QrCode } from "lucide-react";
import Link from "next/link";

export default async function QrCodesPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  await gateBranchAccess(branchId, "view_attendance");

  return (
    <div className="grid gap-4">
      <Link
        href={`/b/${branchId}/attendance?tab=devices`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to devices
      </Link>

      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Daily QR codes
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Print a sheet of student QR codes that the scanner can read at
          the gate.
        </p>
      </header>

      <section className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
        <QrCode className="mx-auto size-10 text-tertiary-foreground" />
        <h2 className="mt-3 text-base font-semibold text-foreground">
          QR rendering coming with QR scanner device integration
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The API endpoint at <code>/api/attendance/scan</code> is live and
          accepts payloads of shape{" "}
          <code>{`{ studentId, eventType, timestamp? }`}</code>. Once a
          scanner integrates we'll render daily codes per student here.
        </p>
      </section>

      <section className="rounded-xl border border-border-soft bg-card p-5">
        <h3 className="text-sm font-semibold text-foreground">
          Payload format
        </h3>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-background-subtle p-3 text-xs text-foreground">
{`POST /api/attendance/scan
Authorization: Bearer <api-key>
Content-Type: application/json

{
  "studentId": "<student-id-or-gr-number>",
  "eventType": "check_in",
  "timestamp": "2026-05-05T08:14:00Z"
}`}
        </pre>
      </section>
    </div>
  );
}
