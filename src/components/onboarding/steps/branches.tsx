// Step 3 — additional branches. Optional + repeatable. Each addBranch /
// removeBranch call updates the server immediately; the local list mirrors
// what came back from getCurrentState, then is augmented as the user adds.
"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ArrowLeft, Plus, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WizardShell } from "../wizard-shell";
import { Field } from "../field";
import { addBranchSchema, type AddBranchInput } from "@/lib/onboarding-schemas";

type BranchRow = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
};

export function BranchesStep({
  initial,
  onBack,
  onNext,
}: {
  initial: BranchRow[];
  onBack: () => void;
  onNext: () => Promise<void>;
}) {
  const [branches, setBranches] = useState<BranchRow[]>(initial);
  const [showForm, setShowForm] = useState(false);
  const addMut = trpc.onboarding.addBranch.useMutation();
  const removeMut = trpc.onboarding.removeBranch.useMutation();

  const form = useForm<AddBranchInput>({
    resolver: zodResolver(addBranchSchema),
    defaultValues: { name: "", address: "", phone: "" },
  });

  return (
    <WizardShell
      step={3}
      heading="Do you have other campuses or branches?"
      subheading="You can add more later — this is just for the ones you already know about."
      footer={
        <>
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <Button variant="action" size="lg" onClick={() => onNext()}>
            {branches.length === 0 ? "Skip — I'll add later" : "Continue"}
            <ArrowRight className="size-4" />
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        {branches.length === 0 && !showForm && (
          <p className="rounded-lg border border-dashed border-border-soft bg-background-subtle p-4 text-center text-sm text-muted-foreground">
            No additional branches yet. You can always add them later from settings.
          </p>
        )}

        {branches.map((b) => (
          <div
            key={b.id}
            className="flex items-start justify-between gap-3 rounded-lg border border-border-soft bg-card p-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{b.name}</p>
              {b.address && (
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{b.address}</p>
              )}
              {b.phone && (
                <p className="mt-0.5 text-xs text-muted-foreground">{b.phone}</p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={removeMut.isPending}
              onClick={async () => {
                try {
                  await removeMut.mutateAsync({ branchId: b.id });
                  setBranches((prev) => prev.filter((x) => x.id !== b.id));
                } catch (e) {
                  console.error(e);
                }
              }}
              aria-label={`Remove ${b.name}`}
            >
              <Trash2 className="size-4 text-danger-fg" />
            </Button>
          </div>
        ))}

        {showForm ? (
          <div className="rounded-lg border border-border-soft bg-card p-4">
            <div className="grid gap-4">
              <Field label="Branch name" error={form.formState.errors.name?.message}>
                <Input {...form.register("name")} placeholder="Johar Town Campus" />
              </Field>
              <Field label="Address" error={form.formState.errors.address?.message}>
                <textarea
                  {...form.register("address")}
                  rows={2}
                  className="min-h-[60px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                />
              </Field>
              <Field label="Phone" hint="Optional" error={form.formState.errors.phone?.message}>
                <Input {...form.register("phone")} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    form.reset();
                    setShowForm(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="action"
                  size="sm"
                  disabled={addMut.isPending}
                  onClick={form.handleSubmit(async (values) => {
                    try {
                      const created = await addMut.mutateAsync(values);
                      if (created) {
                        setBranches((prev) => [
                          ...prev,
                          {
                            id: created.id,
                            name: created.name,
                            address: created.address,
                            phone: created.phone,
                          },
                        ]);
                        form.reset();
                        setShowForm(false);
                      }
                    } catch (e) {
                      form.setError("root", {
                        type: "server",
                        message: e instanceof Error ? e.message : "Save failed",
                      });
                    }
                  })}
                >
                  {addMut.isPending ? "Adding…" : "Add branch"}
                </Button>
              </div>
              {form.formState.errors.root?.message && (
                <p className="text-xs text-danger-fg">{form.formState.errors.root.message}</p>
              )}
            </div>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setShowForm(true)} className="self-start">
            <Plus className="size-4" /> Add another branch
          </Button>
        )}
      </div>
    </WizardShell>
  );
}
