// Fixed-top warning-amber banner shown to a platform admin while they are
// "viewing as" a tenant. Clicking Exit calls admin.endImpersonation and lands
// the admin back on the tenant's detail page.
"use client";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

export function ImpersonationBanner({
  institutionId,
  institutionName,
}: {
  institutionId: string;
  institutionName: string;
}) {
  const router = useRouter();
  const mut = trpc.admin.endImpersonation.useMutation({
    onSuccess: () => {
      router.push(`/admin/tenants/${institutionId}`);
      router.refresh();
    },
  });
  return (
    <div className="sticky top-0 z-50 flex items-center justify-between gap-4 border-b border-warning/40 bg-warning-bg px-4 py-2 text-warning-fg shadow-sm">
      <div className="flex items-center gap-3 text-sm">
        <span className="rounded-full bg-warning px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Impersonating
        </span>
        <span>
          Viewing as <strong>{institutionName}</strong>
        </span>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="border-warning/50 bg-white text-warning-fg hover:bg-background"
        disabled={mut.isPending}
        onClick={() => mut.mutate()}
      >
        {mut.isPending ? "Ending…" : "Exit impersonation"}
      </Button>
    </div>
  );
}
