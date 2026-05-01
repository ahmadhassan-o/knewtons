// Read-only features catalogue. Edits land in a future task.
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { features } from "@/db/schema/billing";
import {
  DataTable,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/admin/data-table";

export default async function FeaturesListPage() {
  const allFeatures = await db
    .select()
    .from(features)
    .orderBy(asc(features.category), asc(features.code));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Features</h1>
        <p className="mt-1 text-sm text-slate-500">
          The catalogue tenants are gated against. Read-only for now — schema edits are still
          driven by `pnpm db:seed`.
        </p>
      </div>
      <DataTable>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Code</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Description</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {allFeatures.map((f) => (
            <TableRow key={f.id}>
              <TableCell className="font-medium text-slate-900">{f.name}</TableCell>
              <TableCell className="font-mono text-xs text-slate-600">{f.code}</TableCell>
              <TableCell className="text-sm capitalize text-slate-700">{f.category ?? "—"}</TableCell>
              <TableCell className="text-sm text-slate-600">{f.description ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </DataTable>
    </div>
  );
}
