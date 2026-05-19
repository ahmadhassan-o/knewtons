// Accounts landing. Defaults to /accounts/expenses; the sidebar entry
// points here so the user lands on the most-used surface. Gated on
// view_fees, same as the rest of the finance routes.
import { redirect } from "next/navigation";
import { gateBranchAccess } from "@/lib/branch-gate";

export default async function BranchAccountsPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  await gateBranchAccess(branchId, "view_fees");
  redirect(`/b/${branchId}/accounts/expenses`);
}
