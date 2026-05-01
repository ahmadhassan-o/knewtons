// Create-tenant page is a thin wrapper around the client form. The (admin)
// layout has already gated the page; the tRPC mutation re-validates platform
// admin server-side.
import { CreateTenantForm } from "@/components/admin/create-tenant-form";

export default function NewTenantPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">Create new tenant</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Provisions an institution, the head-office branch, the owner user, and the initial subscription.
        </p>
      </div>
      <CreateTenantForm />
    </div>
  );
}
