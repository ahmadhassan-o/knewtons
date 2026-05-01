// Create-tenant form. Slug auto-derives from name (kebab-case, ASCII-fold) but
// stays editable. On success we render the temp password block — caller has to
// share it with the owner manually since we don't send email yet.
"use client";
import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function CreateTenantForm() {
  const plansQuery = trpc.admin.listPlans.useQuery();
  const createMutation = trpc.admin.createInstitution.useMutation();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [planCode, setPlanCode] = useState("");
  const [trialDays, setTrialDays] = useState("");
  const [customDomain, setCustomDomain] = useState("");

  const derivedSlug = useMemo(() => slugify(name), [name]);
  const effectiveSlug = slugTouched ? slug : derivedSlug;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!planCode) return;
    await createMutation.mutateAsync({
      name: name.trim(),
      slug: effectiveSlug,
      ownerName: ownerName.trim(),
      ownerEmail: ownerEmail.trim().toLowerCase(),
      planCode,
      trialDays: trialDays ? Number(trialDays) : undefined,
      customDomain: customDomain.trim() || undefined,
    });
  }

  if (createMutation.data) {
    const r = createMutation.data;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Tenant created</CardTitle>
          <CardDescription>
            {r.institution.name} is live at <code className="font-mono">{r.institution.slug}</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {r.tempPassword ? (
            <div className="rounded-lg bg-warning-bg p-4 ring-1 ring-warning/30">
              <div className="text-xs font-bold uppercase tracking-wider text-warning-fg">
                Temporary password — share manually
              </div>
              <div className="mt-2 font-mono text-lg tracking-widest text-warning-fg">
                {r.tempPassword}
              </div>
              <p className="mt-2 text-xs text-warning-fg/90">
                Sign-in: {r.ownerEmail}. This password will not be shown again — copy it now.
              </p>
            </div>
          ) : (
            <p className="rounded-lg border border-border-soft bg-background-subtle p-4 text-sm text-foreground">
              Owner <strong>{r.ownerEmail}</strong> already had an account; no temp password generated.
            </p>
          )}
          <div className="flex gap-3">
            <a href={`/admin/tenants/${r.institution.id}`}>
              <Button variant="action">Open tenant</Button>
            </a>
            <a href="/admin/tenants/new">
              <Button variant="outline">Create another</Button>
            </a>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Institution</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="name">Institution name</Label>
            <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Beaconhouse Lahore" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="slug">Slug (subdomain)</Label>
            <Input
              id="slug"
              required
              value={effectiveSlug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugTouched(true);
              }}
              placeholder="beaconhouse-lahore"
            />
            <p className="text-xs text-tertiary-foreground">{effectiveSlug || "auto"}.knewtons.pk</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="customDomain">Custom domain (optional)</Label>
            <Input id="customDomain" value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="portal.example.com" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Owner</CardTitle>
          <CardDescription>If a user with this email already exists, we link them as owner.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ownerName">Owner name</Label>
            <Input id="ownerName" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Asma Khan" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ownerEmail">Owner email</Label>
            <Input id="ownerEmail" type="email" required value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="owner@example.com" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subscription</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="planCode">Plan</Label>
            <Select value={planCode} onValueChange={setPlanCode}>
              <SelectTrigger id="planCode">
                <SelectValue placeholder={plansQuery.isLoading ? "Loading…" : "Select a plan"} />
              </SelectTrigger>
              <SelectContent>
                {(plansQuery.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.code}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trialDays">Trial days (override)</Label>
            <Input
              id="trialDays"
              type="number"
              min={0}
              max={365}
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              placeholder="Leave blank to use plan default"
            />
          </div>
        </CardContent>
      </Card>

      {createMutation.error && (
        <div className="rounded-lg bg-danger-bg p-3 text-sm text-danger-fg ring-1 ring-danger/20">
          {createMutation.error.message}
        </div>
      )}

      <div className="flex justify-end gap-3">
        <a href="/admin/tenants">
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </a>
        <Button type="submit" variant="action" disabled={createMutation.isPending || !planCode}>
          {createMutation.isPending ? "Creating…" : "Create tenant"}
        </Button>
      </div>
    </form>
  );
}
