// Step 1 — public-facing identity (name, slug, type, contact). The slug is
// auto-generated from the name when the user hasn't touched it manually,
// then becomes editable. Conflicts surface as a form-level error from the
// tRPC CONFLICT response.
"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ArrowLeft, School, BookOpen, Library } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { WizardShell } from "../wizard-shell";
import { Field } from "../field";
import {
  saveInstitutionSchema,
  type SaveInstitutionInput,
  type InstitutionType,
} from "@/lib/onboarding-schemas";

const TYPE_CARDS: { value: InstitutionType; title: string; icon: typeof School }[] = [
  { value: "school", title: "School", icon: School },
  { value: "college", title: "College", icon: BookOpen },
  { value: "school_and_college", title: "Both", icon: Library },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function InstitutionStep({
  initial,
  onBack,
  onNext,
}: {
  initial?: {
    name?: string | null;
    slug?: string | null;
    institutionType?: string | null;
    city?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
  };
  onBack: () => void;
  onNext: () => Promise<void>;
}) {
  const mut = trpc.onboarding.saveInstitution.useMutation();
  const [slugTouched, setSlugTouched] = useState(false);

  const initialName = initial?.name && initial.name !== "(setup in progress)" ? initial.name : "";
  const initialSlug =
    initial?.slug && !initial.slug.startsWith("pending-") ? initial.slug : "";

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SaveInstitutionInput>({
    resolver: zodResolver(saveInstitutionSchema),
    defaultValues: {
      name: initialName,
      slug: initialSlug,
      institutionType: (initial?.institutionType as InstitutionType) ?? "school",
      city: initial?.city ?? "",
      contactEmail: initial?.contactEmail ?? "",
      contactPhone: initial?.contactPhone ?? "",
    },
  });

  const watchedName = watch("name");
  const watchedType = watch("institutionType");

  return (
    <WizardShell
      step={1}
      heading="Tell us about your institution"
      subheading="The basics — we'll use these to set up your tenant."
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
                const msg = e instanceof Error ? e.message : "Save failed";
                if (msg.toLowerCase().includes("slug")) {
                  setError("slug", { type: "server", message: msg });
                } else {
                  setError("root", { type: "server", message: msg });
                }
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
        <Field label="Institution name" error={errors.name?.message}>
          <Input
            {...register("name")}
            placeholder="Lahore Grammar School"
            onChange={(e) => {
              setValue("name", e.target.value);
              if (!slugTouched) setValue("slug", slugify(e.target.value));
            }}
          />
        </Field>

        <Field
          label="Subdomain"
          hint="Your institution will live at <slug>.knewtons.pk"
          error={errors.slug?.message}
        >
          <div className="flex items-center gap-1.5">
            <Input
              {...register("slug")}
              placeholder={watchedName ? slugify(watchedName) : "your-school"}
              onChange={(e) => {
                setSlugTouched(true);
                setValue("slug", slugify(e.target.value));
              }}
            />
            <span className="text-xs text-muted-foreground">.knewtons.pk</span>
          </div>
        </Field>

        <Field label="Institution type" error={errors.institutionType?.message}>
          <div className="grid grid-cols-3 gap-2">
            {TYPE_CARDS.map(({ value, title, icon: Icon }) => {
              const active = watchedType === value;
              return (
                <button
                  type="button"
                  key={value}
                  onClick={() => setValue("institutionType", value)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-lg border px-3 py-4 text-sm font-medium transition",
                    active
                      ? "border-primary-600 bg-primary-50/60 text-primary-700"
                      : "border-border-soft bg-card text-foreground hover:border-primary-200",
                  )}
                >
                  <Icon className="size-5" />
                  {title}
                </button>
              );
            })}
          </div>
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="City" hint="Optional" error={errors.city?.message}>
            <Input {...register("city")} placeholder="Lahore" />
          </Field>
          <Field label="Contact email" hint="Optional" error={errors.contactEmail?.message}>
            <Input type="email" {...register("contactEmail")} placeholder="info@example.com" />
          </Field>
        </div>
        <Field label="Contact phone" hint="Optional" error={errors.contactPhone?.message}>
          <Input {...register("contactPhone")} placeholder="+92 300 1234567" />
        </Field>

        {errors.root?.message && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {errors.root.message}
          </p>
        )}
      </div>
    </WizardShell>
  );
}

