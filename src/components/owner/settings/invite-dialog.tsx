// Invite form. Roles available are filtered by team.getRoleOptions —
// owners get the full assignable set, branch admins get the line-role
// subset. On success we hand off to the InviteSuccessDialog so the
// inviter can copy the temp password before it disappears.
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/onboarding/field";
import { ROLE_LABELS, type Role } from "@/lib/permissions";

type Branch = { id: string; name: string; code: string; isHeadOffice: boolean };

const formSchema = z.object({
  email: z.string().email("Invalid email"),
  name: z.string().trim().min(2).max(80),
  role: z.string().min(1),
  branchId: z.string().min(1).optional(),
});
type FormValues = z.infer<typeof formSchema>;

export function InviteDialog({
  open,
  onOpenChange,
  branches,
  onInvited,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  branches: Branch[];
  onInvited: (result: {
    email: string;
    tempPassword: string;
    emailSent: boolean;
    emailError?: string;
  }) => void;
}) {
  const rolesQuery = trpc.team.getRoleOptions.useQuery(undefined, {
    enabled: open,
  });
  const invite = trpc.team.invite.useMutation();

  const headOffice = branches.find((b) => b.isHeadOffice);
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      name: "",
      role: "",
      branchId: headOffice?.id,
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        email: "",
        name: "",
        role: rolesQuery.data?.[0] ?? "",
        branchId: headOffice?.id,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rolesQuery.data]);

  const watchedRole = watch("role");
  const watchedBranch = watch("branchId");

  async function onSubmit(values: FormValues) {
    try {
      const result = await invite.mutateAsync({
        email: values.email,
        name: values.name,
        role: values.role as Role as never, // server enum narrower than Role
        branchId: values.branchId,
      });
      onOpenChange(false);
      onInvited({
        email: result.email,
        tempPassword: result.tempPassword,
        emailSent: result.emailSent,
        emailError: result.emailError,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Invite failed";
      if (msg.toLowerCase().includes("email")) {
        setError("email", { type: "server", message: msg });
      } else {
        toast.error(msg);
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite team member</DialogTitle>
          <DialogDescription>
            We'll create their account and email a sign-in link with a one-time password.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" error={errors.name?.message}>
              <Input {...register("name")} placeholder="Sara Khan" />
            </Field>
            <Field label="Email" error={errors.email?.message}>
              <Input type="email" {...register("email")} placeholder="sara@example.com" />
            </Field>
          </div>

          <Field
            label="Role"
            error={errors.role?.message}
            hint={rolesQuery.isLoading ? "Loading roles…" : undefined}
          >
            <select
              value={watchedRole}
              onChange={(e) => setValue("role", e.target.value, { shouldDirty: true })}
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              disabled={rolesQuery.isLoading || !rolesQuery.data?.length}
            >
              <option value="" disabled>
                Select a role…
              </option>
              {rolesQuery.data?.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Branch" error={errors.branchId?.message}>
            <select
              value={watchedBranch ?? ""}
              onChange={(e) =>
                setValue("branchId", e.target.value || undefined, { shouldDirty: true })
              }
              className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <option value="">— Institution-wide —</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.isHeadOffice ? " (Head Office)" : ""}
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
            {isSubmitting ? "Sending…" : "Send invite"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
