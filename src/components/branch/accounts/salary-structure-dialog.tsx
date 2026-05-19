// Structure editor — basic salary + repeatable allowance rows +
// repeatable deduction rows + attendance_linked toggle. Save calls
// salary.structureUpsert; the upsert replaces the components list
// atomically. When attendance_linked is on, surfaces the "no staff
// attendance source — adjust manually" note because the salary
// generator always emits 0 there in v1.
"use client";
import * as React from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, AlertCircle } from "lucide-react";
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

const componentSchema = z.object({
  kind: z.enum(["allowance", "deduction"]),
  label: z.string().trim().min(1, "Label required").max(80),
  amount: z.coerce.number().nonnegative(),
});

const formSchema = z.object({
  basicSalary: z.coerce.number().nonnegative(),
  attendanceLinked: z.boolean(),
  effectiveFrom: z.string().min(1, "Required"),
  allowances: z.array(componentSchema).max(20),
  deductions: z.array(componentSchema).max(20),
});

type FormValues = z.input<typeof formSchema>;

export type StructureDialogInitial = {
  basicSalary: string;
  attendanceLinked: boolean;
  effectiveFrom: string;
  components: { kind: "allowance" | "deduction"; label: string; amount: string }[];
};

export function SalaryStructureDialog({
  open,
  onOpenChange,
  branchId,
  staffId,
  staffName,
  initial,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  branchId: string;
  staffId: string;
  staffName: string;
  initial: StructureDialogInitial | null;
}) {
  const utils = trpc.useUtils();
  const upsert = trpc.salary.structureUpsert.useMutation();
  const today = new Date().toISOString().slice(0, 10);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      basicSalary: initial ? Number(initial.basicSalary) : (0 as number),
      attendanceLinked: initial?.attendanceLinked ?? false,
      effectiveFrom: initial?.effectiveFrom ?? today,
      allowances:
        initial?.components
          .filter((c) => c.kind === "allowance")
          .map((c) => ({
            kind: "allowance" as const,
            label: c.label,
            amount: Number(c.amount),
          })) ?? [],
      deductions:
        initial?.components
          .filter((c) => c.kind === "deduction")
          .map((c) => ({
            kind: "deduction" as const,
            label: c.label,
            amount: Number(c.amount),
          })) ?? [],
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        basicSalary: initial ? Number(initial.basicSalary) : (0 as number),
        attendanceLinked: initial?.attendanceLinked ?? false,
        effectiveFrom: initial?.effectiveFrom ?? today,
        allowances:
          initial?.components
            .filter((c) => c.kind === "allowance")
            .map((c) => ({
              kind: "allowance" as const,
              label: c.label,
              amount: Number(c.amount),
            })) ?? [],
        deductions:
          initial?.components
            .filter((c) => c.kind === "deduction")
            .map((c) => ({
              kind: "deduction" as const,
              label: c.label,
              amount: Number(c.amount),
            })) ?? [],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  const allowances = useFieldArray({ control: form.control, name: "allowances" });
  const deductions = useFieldArray({ control: form.control, name: "deductions" });

  const watched = form.watch();
  const basic = Number(watched.basicSalary) || 0;
  const sumAllow = (watched.allowances || []).reduce(
    (s, r) => s + (Number(r.amount) || 0),
    0,
  );
  const sumDed = (watched.deductions || []).reduce(
    (s, r) => s + (Number(r.amount) || 0),
    0,
  );
  const grossNet = basic + sumAllow - sumDed;

  async function onSubmit(values: FormValues) {
    try {
      await upsert.mutateAsync({
        staffId,
        basicSalary: Number(values.basicSalary),
        attendanceLinked: values.attendanceLinked,
        effectiveFrom: values.effectiveFrom,
        components: [
          ...values.allowances.map((c) => ({
            kind: "allowance" as const,
            label: c.label,
            amount: Number(c.amount),
          })),
          ...values.deductions.map((c) => ({
            kind: "deduction" as const,
            label: c.label,
            amount: Number(c.amount),
          })),
        ],
      });
      toast.success("Salary structure saved.");
      await utils.salary.structureList.invalidate({ branchId });
      await utils.salary.structureByStaff.invalidate({ staffId });
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Salary structure — {staffName}</DialogTitle>
          <DialogDescription>
            Set the standing monthly pay. Allowances add to the basic; deductions subtract before
            the net.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Basic salary (Rs)" error={form.formState.errors.basicSalary?.message}>
              <Input type="number" step="0.01" min="0" {...form.register("basicSalary")} />
            </Field>
            <Field
              label="Effective from"
              error={form.formState.errors.effectiveFrom?.message}
            >
              <Input type="date" {...form.register("effectiveFrom")} />
            </Field>
          </div>

          <label className="flex items-center gap-2 rounded-md border border-border-soft bg-background-subtle/40 p-3 text-sm">
            <input
              type="checkbox"
              {...form.register("attendanceLinked")}
              className="size-4 accent-primary-600"
            />
            <span className="flex-1">
              Link this staff member&apos;s salary to attendance
            </span>
          </label>

          {watched.attendanceLinked && (
            <div className="flex items-start gap-2 rounded-md bg-warning-bg px-3 py-2 text-xs text-warning-fg">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                No staff attendance source yet — the attendance deduction stays
                0 and you can adjust each payslip manually if needed.
              </span>
            </div>
          )}

          <ComponentList
            title="Allowances"
            tone="success"
            fields={allowances.fields}
            register={form.register}
            errors={form.formState.errors.allowances}
            remove={(i) => allowances.remove(i)}
            add={() =>
              allowances.append({
                kind: "allowance",
                label: "",
                amount: 0,
              })
            }
            namePrefix="allowances"
          />

          <ComponentList
            title="Deductions"
            tone="danger"
            fields={deductions.fields}
            register={form.register}
            errors={form.formState.errors.deductions}
            remove={(i) => deductions.remove(i)}
            add={() =>
              deductions.append({
                kind: "deduction",
                label: "",
                amount: 0,
              })
            }
            namePrefix="deductions"
          />

          <div className="grid grid-cols-2 gap-4 rounded-lg bg-primary-50 px-4 py-3 text-sm sm:grid-cols-4">
            <Summary label="Basic" value={basic} />
            <Summary label="+ Allowances" value={sumAllow} />
            <Summary label="− Deductions" value={sumDed} />
            <Summary
              label="Net (before advance)"
              value={grossNet}
              emphasis
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={upsert.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="action" disabled={upsert.isPending}>
              {upsert.isPending && <Loader2 className="size-4 animate-spin" />}
              Save structure
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ComponentList({
  title,
  tone,
  fields,
  register,
  errors,
  remove,
  add,
  namePrefix,
}: {
  title: string;
  tone: "success" | "danger";
  fields: { id: string }[];
  register: ReturnType<typeof useForm<FormValues>>["register"];
  errors: unknown;
  remove: (i: number) => void;
  add: () => void;
  namePrefix: "allowances" | "deductions";
}) {
  return (
    <div className="rounded-md border border-border-soft">
      <header className="flex items-center justify-between gap-2 border-b border-border-soft bg-background-subtle/40 px-3 py-2">
        <h4
          className={
            tone === "success"
              ? "text-sm font-semibold text-success-fg"
              : "text-sm font-semibold text-danger-fg"
          }
        >
          {title}
        </h4>
        <Button type="button" size="sm" variant="outline" onClick={add}>
          <Plus className="size-4" /> Add
        </Button>
      </header>
      {fields.length === 0 ? (
        <p className="px-3 py-3 text-xs text-muted-foreground">
          None — click <b>Add</b> to insert a row.
        </p>
      ) : (
        <ul className="divide-y divide-border-soft">
          {fields.map((f, i) => (
            <li key={f.id} className="flex flex-wrap items-end gap-2 px-3 py-2">
              <div className="min-w-[140px] flex-1">
                <Input
                  placeholder="Label (e.g. House rent)"
                  {...register(`${namePrefix}.${i}.label` as const)}
                />
              </div>
              <div className="w-28">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Amount"
                  {...register(`${namePrefix}.${i}.amount` as const)}
                />
              </div>
              <input
                type="hidden"
                value={namePrefix === "allowances" ? "allowance" : "deduction"}
                {...register(`${namePrefix}.${i}.kind` as const)}
              />
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Remove"
                onClick={() => remove(i)}
              >
                <Trash2 className="size-4 text-danger-fg" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Summary({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: number;
  emphasis?: boolean;
}) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={
          emphasis
            ? "mt-0.5 text-base font-bold tabular-nums text-primary-700"
            : "mt-0.5 text-sm font-semibold tabular-nums text-foreground"
        }
      >
        Rs {value.toLocaleString(undefined, { minimumFractionDigits: 0 })}
      </p>
    </div>
  );
}
