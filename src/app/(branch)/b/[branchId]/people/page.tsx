// /people is a tab-shell with no canonical landing — redirect to the
// Students tab so the URL bar always reflects which surface the user is
// looking at. Keeps deep-linking + back/forward sane.
import { redirect } from "next/navigation";

export default async function BranchPeoplePage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { branchId } = await params;
  redirect(`/b/${branchId}/people/students`);
}
