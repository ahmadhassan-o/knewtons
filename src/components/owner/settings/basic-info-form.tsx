// Basic-info form on the institution settings page. Posts to
// institution.update; surfaces slug-conflict errors inline on the slug
// field so the user knows exactly what to change.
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
import { cn } from "@/lib/utils";

const TYPES = ["school", "college", "school_and_college"] as const;
type InstitutionType = (typeof TYPES)[number];

const TYPE_LABELS: Record<InstitutionType, string> = {
  school: "School",
  college: "College",
  school_and_college: "Both",
};

// Mirrors the server-side schema in src/server/routers/institution.ts.
const formSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(120),
  slug: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "Lowercase letters, digits, hyphens"),
  institutionType: z.enum(TYPES),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  contactEmail: z.string().email("Invalid email").optional().or(z.literal("")),
  contactPhone: z.string().trim().max(40).optional().or(z.literal("")),
});
type FormValues = z.infer<typeof formSchema>;

export function BasicInfoForm({
  initial,
}: {
  initial: {
    name: string;
    slug: string;
    institutionType: InstitutionType | null;
    city: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
  };
}) {
  const utils = trpc.useUtils();
  const update = trpc.institution.update.useMutation();

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: initial.name,
      slug: initial.slug,
      institutionType: (initial.institutionType ?? "school") as InstitutionType,
      city: initial.city ?? "",
      contactEmail: initial.contactEmail ?? "",
      contactPhone: initial.contactPhone ?? "",
    },
  });

  const watchedType = watch("institutionType");
  const watchedSlug = watch("slug");

  async function onSubmit(values: FormValues) {
    try {
      await update.mutateAsync(values);
      reset(values);
      await utils.institution.getMine.invalidate();
      toast.success("Institution saved.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Save failed";
      if (msg.toLowerCase().includes("slug")) {
        setError("slug", { type: "server", message: msg });
      } else {
        toast.error(msg);
      }
    }
  }

  return (
    <SettingsSection
      title="Basic information"
      description="Public-facing identity used across vouchers, result cards, and the parent portal."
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
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid gap-5 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <Field label="Institution name" error={errors.name?.message}>
            <Input {...register("name")} placeholder="Lahore Grammar School" />
          </Field>
        </div>

        <div className="sm:col-span-2">
          <Field
            label="Slug"
            hint={`${watchedSlug || "your-school"}.knewtons.pk`}
            error={errors.slug?.message}
          >
            <Input
              {...register("slug")}
              onChange={(e) =>
                setValue("slug", e.target.value.toLowerCase(), { shouldDirty: true })
              }
              placeholder="lahore-grammar"
            />
          </Field>
        </div>

        <div className="sm:col-span-2">
          <Field label="Institution type" error={errors.institutionType?.message}>
            <div className="grid grid-cols-3 gap-2">
              {TYPES.map((value) => {
                const active = watchedType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setValue("institutionType", value, { shouldDirty: true })}
                    className={cn(
                      "rounded-lg border px-3 py-3 text-sm font-medium transition",
                      active
                        ? "border-primary-600 bg-primary-50/60 text-primary-700"
                        : "border-border-soft bg-card text-foreground hover:border-primary-200",
                    )}
                  >
                    {TYPE_LABELS[value]}
                  </button>
                );
              })}
            </div>
          </Field>
        </div>

        <Field label="City" hint="Optional" error={errors.city?.message}>
          <Input {...register("city")} placeholder="Lahore" />
        </Field>

        <Field label="Contact email" hint="Optional" error={errors.contactEmail?.message}>
          <Input
            type="email"
            {...register("contactEmail")}
            placeholder="info@example.com"
          />
        </Field>

        <div className="sm:col-span-2">
          <Field
            label="Contact phone"
            hint="Optional"
            error={errors.contactPhone?.message}
          >
            <Input {...register("contactPhone")} placeholder="+92 300 1234567" />
          </Field>
        </div>
      </form>
    </SettingsSection>
  );
}
