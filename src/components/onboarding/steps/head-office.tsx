// Step 2 — head office branch. Every institution must have exactly one,
// so this step is required (no skip). Idempotent server-side: editing on
// resume updates the existing row instead of creating duplicates.
"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ArrowLeft } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WizardShell } from "../wizard-shell";
import { Field } from "../field";
import {
  saveHeadOfficeSchema,
  type SaveHeadOfficeInput,
} from "@/lib/onboarding-schemas";

export function HeadOfficeStep({
  initial,
  onBack,
  onNext,
}: {
  initial?: {
    name?: string | null;
    address?: string | null;
    phone?: string | null;
  };
  onBack: () => void;
  onNext: () => Promise<void>;
}) {
  const mut = trpc.onboarding.saveHeadOffice.useMutation();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SaveHeadOfficeInput>({
    resolver: zodResolver(saveHeadOfficeSchema),
    defaultValues: {
      name: initial?.name ?? "Head Office",
      address: initial?.address ?? "",
      phone: initial?.phone ?? "",
      inChargeName: "",
    },
  });

  return (
    <WizardShell
      step={2}
      heading="Where's your main location?"
      subheading="This is your head office — the primary branch every other branch reports to."
      footer={
        <>
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <Button
            variant="action"
            size="lg"
            disabled={isSubmitting}
            onClick={handleSubmit(async (values) => {
              try {
                await mut.mutateAsync(values);
                await onNext();
              } catch (e) {
                setError("root", {
                  type: "server",
                  message: e instanceof Error ? e.message : "Save failed",
                });
              }
            })}
          >
            {isSubmitting ? "Saving…" : "Continue"}
            <ArrowRight className="size-4" />
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <Field label="Branch name" error={errors.name?.message}>
          <Input {...register("name")} />
        </Field>

        <Field label="Address" error={errors.address?.message}>
          <textarea
            {...register("address")}
            rows={3}
            placeholder="123 Main Boulevard, Gulberg III"
            className="min-h-[80px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-tertiary-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger"
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Phone" hint="Optional" error={errors.phone?.message}>
            <Input {...register("phone")} placeholder="+92 42 35777000" />
          </Field>
          <Field label="Person in charge" hint="Optional" error={errors.inChargeName?.message}>
            <Input {...register("inChargeName")} placeholder="Principal's name" />
          </Field>
        </div>

        {errors.root?.message && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {errors.root.message}
          </p>
        )}
      </div>
    </WizardShell>
  );
}
