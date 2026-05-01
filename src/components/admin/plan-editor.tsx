// Checkbox grid + save button for a plan's feature set. Groups by category.
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Feature = { code: string; name: string; category: string };

export function PlanEditor({
  planId,
  features,
  initialCodes,
}: {
  planId: string;
  features: Feature[];
  initialCodes: string[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialCodes));

  const mut = trpc.admin.updatePlanFeatures.useMutation({
    onSuccess: () => router.refresh(),
  });

  const byCategory = features.reduce<Record<string, Feature[]>>((acc, f) => {
    (acc[f.category] ??= []).push(f);
    return acc;
  }, {});

  function toggle(code: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  function save() {
    mut.mutate({ planId, featureCodes: Array.from(selected) });
  }

  return (
    <div className="space-y-5">
      {Object.entries(byCategory).map(([category, items]) => (
        <Card key={category}>
          <CardHeader>
            <CardTitle className="capitalize">{category}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {items.map((f) => (
              <label
                key={f.code}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border-soft bg-card px-3 py-2 transition-colors hover:border-primary-600 hover:bg-primary-50/40"
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-primary-600"
                  checked={selected.has(f.code)}
                  onChange={() => toggle(f.code)}
                />
                <div>
                  <div className="text-sm font-medium text-foreground">{f.name}</div>
                  <div className="font-mono text-xs text-tertiary-foreground">{f.code}</div>
                </div>
              </label>
            ))}
          </CardContent>
        </Card>
      ))}

      {mut.error && (
        <div className="rounded-lg bg-danger-bg p-3 text-sm text-danger-fg ring-1 ring-danger/20">
          {mut.error.message}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {selected.size} {selected.size === 1 ? "feature" : "features"} selected
        </p>
        <Button variant="action" onClick={save} disabled={mut.isPending}>
          {mut.isPending ? "Saving…" : "Save plan features"}
        </Button>
      </div>
    </div>
  );
}
