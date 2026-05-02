// Change-password form. Mounts inside its own SettingsSection so it has
// a separate save button from the rest of the profile page. Wrong-current
// surfaces inline; everything else is a toast.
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

const formSchema = z
  .object({
    currentPassword: z.string().min(1, "Required"),
    newPassword: z.string().min(8, "At least 8 characters").max(200),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    message: "Passwords don't match",
    path: ["confirm"],
  });
type FormValues = z.infer<typeof formSchema>;

export function PasswordForm() {
  const change = trpc.profile.changePassword.useMutation();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
  });

  async function onSubmit(values: FormValues) {
    try {
      await change.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      reset({ currentPassword: "", newPassword: "", confirm: "" });
      toast.success("Password changed.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Change failed";
      if (msg.toLowerCase().includes("incorrect") || msg.toLowerCase().includes("unauthorized")) {
        setError("currentPassword", { type: "server", message: "Current password is incorrect." });
      } else {
        toast.error(msg);
      }
    }
  }

  return (
    <SettingsSection
      title="Change password"
      description="Pick a strong, unique password — at least 8 characters."
      footer={
        <Button
          variant="action"
          disabled={isSubmitting}
          onClick={handleSubmit(onSubmit)}
        >
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          {isSubmitting ? "Saving…" : "Update password"}
        </Button>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="grid max-w-md gap-4">
        <Field label="Current password" error={errors.currentPassword?.message}>
          <Input
            type="password"
            autoComplete="current-password"
            {...register("currentPassword")}
          />
        </Field>
        <Field label="New password" error={errors.newPassword?.message}>
          <Input
            type="password"
            autoComplete="new-password"
            {...register("newPassword")}
          />
        </Field>
        <Field label="Confirm new password" error={errors.confirm?.message}>
          <Input
            type="password"
            autoComplete="new-password"
            {...register("confirm")}
          />
        </Field>
      </form>
    </SettingsSection>
  );
}
