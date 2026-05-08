// Add / edit dialog used by the branches table. One dialog component
// drives both modes — when `branch` is supplied we treat it as an edit;
// otherwise it's a create. The server is idempotent enough that the
// caller doesn't have to worry about which mutation to fire — we pick the
// right one based on which prop arrived.
"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";

type Member = { id: string; name: string; email: string };
type Branch = {
  id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  headUserId: string | null;
  type?: "school" | "college";
};

const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .regex(/^[A-Z0-9]+$/, "Uppercase letters and digits only")
  .or(z.literal(""));

const formSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: codeSchema,
  address: z.string().trim().min(2, "Address is required").max(500),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  headUserId: z.string().nullable().optional(),
  type: z.enum(["school", "college"]).default("school"),
});
type FormValues = z.input<typeof formSchema>;

function deriveCode(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("")
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4) || "BR"
  );
}

export function BranchDialog({
  open,
  onOpenChange,
  branch,
  members,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branch?: Branch;
  members: Member[];
  onSaved: () => void | Promise<void>;
}) {
  const isEdit = !!branch;
  const create = trpc.branch.create.useMutation();
  const update = trpc.branch.update.useMutation();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: branch?.name ?? "",
      code: branch?.code ?? "",
      address: branch?.address ?? "",
      phone: branch?.phone ?? "",
      email: branch?.email ?? "",
      headUserId: branch?.headUserId ?? null,
      type: branch?.type ?? "school",
    },
  });

  // Reset the form whenever the dialog opens with a different branch — so
  // editing one row, closing, and editing another doesn't leak values.
  React.useEffect(() => {
    if (open) {
      reset({
        name: branch?.name ?? "",
        code: branch?.code ?? "",
        address: branch?.address ?? "",
        phone: branch?.phone ?? "",
        email: branch?.email ?? "",
        headUserId: branch?.headUserId ?? null,
        type: branch?.type ?? "school",
      });
    }
  }, [open, branch, reset]);

  const watchedHead = watch("headUserId");
  const watchedName = watch("name");
  const watchedCode = watch("code");
  const watchedType = watch("type");

  async function onSubmit(values: FormValues) {
    try {
      const payload = {
        name: values.name,
        code: values.code || undefined,
        address: values.address,
        phone: values.phone || undefined,
        email: values.email || undefined,
        headUserId: values.headUserId ?? null,
      };
      if (isEdit && branch) {
        // Edit path — branch.update doesn't accept type today; type
        // changes are super-admin only and live on /admin/tenants.
        await update.mutateAsync({ id: branch.id, ...payload });
        toast.success("Branch updated.");
      } else {
        await create.mutateAsync({ ...payload, type: values.type });
        toast.success("Branch added.");
      }
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit branch — ${branch.name}` : "Add branch"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update the branch details. Code stays unique within your institution."
              : "Add a new campus or location. Head office is created automatically during onboarding."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4">
          <Field label="Branch name" error={errors.name?.message}>
            <Input
              {...register("name")}
              placeholder="Johar Town Campus"
              onChange={(e) => {
                const v = e.target.value;
                setValue("name", v, { shouldDirty: true });
                if (!isEdit && (!watchedCode || watchedCode === deriveCode(watchedName))) {
                  setValue("code", deriveCode(v), { shouldDirty: true });
                }
              }}
            />
          </Field>

          <Field
            label="Short code"
            hint="Auto-generated; editable. 2–10 uppercase chars."
            error={errors.code?.message}
          >
            <Input
              {...register("code")}
              onChange={(e) =>
                setValue("code", e.target.value.toUpperCase(), { shouldDirty: true })
              }
              className="font-mono"
              placeholder="JTC"
            />
          </Field>

          <Field label="Address" error={errors.address?.message}>
            <textarea
              {...register("address")}
              rows={2}
              placeholder="Block J, Johar Town, Lahore"
              className="min-h-[60px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger"
            />
          </Field>

          {!isEdit && (
            <Field
              label="Type"
              hint="Schools track per-month unpaid receipts; colleges support installment plans. Cannot be changed without super admin override."
              error={errors.type?.message}
            >
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { v: "school", label: "School" },
                    { v: "college", label: "College" },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    onClick={() =>
                      setValue("type", o.v, { shouldDirty: true })
                    }
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm font-medium transition",
                      watchedType === o.v
                        ? "border-primary-600 bg-primary-50 text-primary-700"
                        : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" hint="Optional" error={errors.phone?.message}>
              <Input {...register("phone")} placeholder="+92 42 35777000" />
            </Field>
            <Field label="Email" hint="Optional" error={errors.email?.message}>
              <Input type="email" {...register("email")} placeholder="branch@example.com" />
            </Field>
          </div>

          <Field label="Head" hint="Optional" error={errors.headUserId?.message}>
            <select
              value={watchedHead ?? ""}
              onChange={(e) =>
                setValue("headUserId", e.target.value || null, { shouldDirty: true })
              }
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <option value="">— Not assigned —</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · {m.email}
                </option>
              ))}
            </select>
          </Field>
        </form>

        <DialogFooter className="-mx-5 -mb-5 px-5 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={isSubmitting}
            onClick={handleSubmit(onSubmit)}
          >
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            {isSubmitting ? "Saving…" : isEdit ? "Save changes" : "Add branch"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
