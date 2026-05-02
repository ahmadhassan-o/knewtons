// Personal info form — name + CNIC. Email is intentionally read-only:
// changing it goes through Better-Auth's email-change flow which we'll
// wire later, and silently letting users edit it here would mismatch the
// session.
"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/onboarding/field";
import { SettingsSection } from "./section";

const formSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(80),
  cnic: z
    .string()
    .trim()
    .regex(/^\d{5}-?\d{7}-?\d{1}$/, "13 digits, e.g. 35202-1234567-8")
    .or(z.literal("")),
});
type FormValues = z.infer<typeof formSchema>;

export function ProfileForm({
  initial,
}: {
  initial: { name: string; cnic: string | null; email: string };
}) {
  const utils = trpc.useUtils();
  const update = trpc.profile.update.useMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: initial.name,
      cnic: initial.cnic ?? "",
    },
  });

  async function onSubmit(values: FormValues) {
    try {
      await update.mutateAsync({
        name: values.name,
        cnic: values.cnic || null,
      });
      reset(values);
      await utils.profile.getMine.invalidate();
      toast.success("Profile saved.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  return (
    <SettingsSection
      title="Personal information"
      footer={
        <Button
          variant="action"
          disabled={!isDirty || isSubmitting}
          onClick={handleSubmit(onSubmit)}
        >
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          {isSubmitting ? "Saving…" : "Save changes"}
        </Button>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors.name?.message}>
          <Input {...register("name")} />
        </Field>
        <Field
          label="Email"
          hint="To change your email, contact support."
        >
          <Input value={initial.email} readOnly disabled />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="CNIC"
            hint="Optional · format: 35202-1234567-8"
            error={errors.cnic?.message}
          >
            <Input {...register("cnic")} className="font-mono" placeholder="35202-1234567-8" />
          </Field>
        </div>
      </form>
    </SettingsSection>
  );
}
