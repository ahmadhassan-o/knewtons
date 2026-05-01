// Plans list. Server-fetches every plan + its feature count.
import Link from "next/link";
import { asc, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { plans, planFeatures } from "@/db/schema/billing";
import {
  DataTable,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/admin/data-table";

export default async function PlansListPage() {
  const allPlans = await db.select().from(plans).orderBy(asc(plans.displayOrder));
  const featureCountByPlan = new Map<string, number>();
  await Promise.all(
    allPlans.map(async (p) => {
      const [{ n }] = await db
        .select({ n: count() })
        .from(planFeatures)
        .where(eq(planFeatures.planId, p.id));
      featureCountByPlan.set(p.id, Number(n));
    }),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Plans</h1>
        <p className="mt-1 text-sm text-slate-500">
          The plans tenants subscribe to. Click a plan to edit its feature set.
        </p>
      </div>
      <DataTable>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Code</TableHead>
            <TableHead>Order</TableHead>
            <TableHead>Trial days</TableHead>
            <TableHead>Active</TableHead>
            <TableHead className="text-right">Features</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {allPlans.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <Link
                  href={`/admin/plans/${p.id}`}
                  className="font-medium text-slate-900 hover:text-primary-700"
                >
                  {p.name}
                </Link>
                {p.isDefaultTrial && (
                  <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
                    Default trial
                  </span>
                )}
              </TableCell>
              <TableCell className="font-mono text-xs text-slate-600">{p.code}</TableCell>
              <TableCell className="text-sm text-slate-700">{p.displayOrder}</TableCell>
              <TableCell className="text-sm text-slate-700">{p.trialDays}</TableCell>
              <TableCell className="text-sm text-slate-700">{p.isActive ? "Yes" : "No"}</TableCell>
              <TableCell className="text-right text-sm tabular-nums text-slate-700">
                {featureCountByPlan.get(p.id) ?? 0}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </DataTable>
    </div>
  );
}
