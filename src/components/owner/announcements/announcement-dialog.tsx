// Owner-side composer for a new announcement. Targeting is optional —
// empty arrays send to everyone. Default expiry of 30 days keeps stale
// banners from accumulating without owners having to manually deactivate.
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
import { ROLE_LABELS } from "@/lib/permissions";

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low", color: "bg-background-subtle" },
  { value: "normal", label: "Normal", color: "bg-info" },
  { value: "high", label: "High", color: "bg-warning" },
  { value: "urgent", label: "Urgent", color: "bg-danger" },
] as const;

const ROLE_OPTIONS = [
  "branch_admin",
  "accountant",
  "receptionist",
  "academic_coordinator",
  "teacher",
  "class_teacher",
  "hr",
] as const;

const formSchema = z.object({
  title: z.string().min(1, "Required").max(200),
  body: z.string().min(1, "Required").max(5000),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  targetBranches: z.array(z.string()),
  targetRoles: z.array(z.string()),
  expiresAt: z.string(),
});
type FormValues = z.infer<typeof formSchema>;

function isoDays(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

export function AnnouncementDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onCreated: () => Promise<void> | void;
}) {
  const create = trpc.announcement.create.useMutation();
  const branchList = trpc.branch.list.useQuery(undefined, { enabled: open });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      body: "",
      priority: "normal",
      targetBranches: [],
      targetRoles: [],
      expiresAt: isoDays(30),
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        title: "",
        body: "",
        priority: "normal",
        targetBranches: [],
        targetRoles: [],
        expiresAt: isoDays(30),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const watchedPriority = watch("priority");
  const watchedBranches = watch("targetBranches");
  const watchedRoles = watch("targetRoles");

  function toggleBranch(id: string) {
    const cur = watchedBranches ?? [];
    setValue(
      "targetBranches",
      cur.includes(id) ? cur.filter((v) => v !== id) : [...cur, id],
      { shouldDirty: true },
    );
  }
  function toggleRole(role: string) {
    const cur = watchedRoles ?? [];
    setValue(
      "targetRoles",
      cur.includes(role) ? cur.filter((v) => v !== role) : [...cur, role],
      { shouldDirty: true },
    );
  }

  async function onSubmit(values: FormValues) {
    try {
      await create.mutateAsync({
        title: values.title,
        body: values.body,
        priority: values.priority,
        targetBranches: values.targetBranches,
        targetRoles: values.targetRoles as never,
        expiresAt: values.expiresAt ? new Date(values.expiresAt) : null,
      });
      toast.success("Announcement published.");
      onOpenChange(false);
      await onCreated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not publish.");
    }
  }

  const branches = (branchList.data ?? []).map((r) => r.branch);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New announcement</DialogTitle>
          <DialogDescription>
            Reach all your branches at once. Leave a target empty to send to
            everyone.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4">
          <Field label="Title" error={errors.title?.message}>
            <Input
              {...register("title")}
              placeholder="School closed on Friday for maintenance"
              maxLength={200}
            />
          </Field>

          <Field label="Body" error={errors.body?.message}>
            <textarea
              {...register("body")}
              rows={5}
              maxLength={5000}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              placeholder="Details everyone needs to know…"
            />
          </Field>

          <Field label="Priority" error={errors.priority?.message}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRIORITY_OPTIONS.map((p) => (
                <label
                  key={p.value}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition",
                    watchedPriority === p.value
                      ? "border-primary-600 bg-primary-50 text-primary-700"
                      : "border-border-soft bg-card hover:border-primary-300",
                  )}
                >
                  <input
                    type="radio"
                    value={p.value}
                    {...register("priority")}
                    className="hidden"
                  />
                  <span
                    className={cn("size-2 rounded-full", p.color)}
                    aria-hidden
                  />
                  {p.label}
                </label>
              ))}
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target branches" hint="Empty = all">
              {branchList.isLoading ? (
                <p className="text-xs text-muted-foreground">Loading…</p>
              ) : branches.length === 0 ? (
                <p className="text-xs text-muted-foreground">No branches.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {branches.map((b) => {
                    const active = (watchedBranches ?? []).includes(b.id);
                    return (
                      <button
                        type="button"
                        key={b.id}
                        onClick={() => toggleBranch(b.id)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition",
                          active
                            ? "border-primary-600 bg-primary-100 text-primary-700"
                            : "border-border-soft bg-card text-muted-foreground hover:border-primary-300",
                        )}
                      >
                        {b.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>

            <Field label="Target roles" hint="Empty = all">
              <div className="flex flex-wrap gap-2">
                {ROLE_OPTIONS.map((r) => {
                  const active = (watchedRoles ?? []).includes(r);
                  return (
                    <button
                      type="button"
                      key={r}
                      onClick={() => toggleRole(r)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition",
                        active
                          ? "border-primary-600 bg-primary-100 text-primary-700"
                          : "border-border-soft bg-card text-muted-foreground hover:border-primary-300",
                      )}
                    >
                      {ROLE_LABELS[r]}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>

          <Field
            label="Expires at"
            hint="Defaults to 30 days from now"
            error={errors.expiresAt?.message}
          >
            <Input type="date" {...register("expiresAt")} />
          </Field>

          <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="action" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              Publish
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
