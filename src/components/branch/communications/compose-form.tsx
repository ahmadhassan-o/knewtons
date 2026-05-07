// Send-message composer. Recipient mode is a radio group; the rest of
// the form re-arranges based on which mode is active. We keep all
// state local (no react-hook-form) because the form is small and the
// dynamic recipient picker is awkward to express through a single
// schema.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Send,
  User,
  Users,
  Building2,
  Briefcase,
  GraduationCap,
  MessageSquare,
  AtSign,
  Loader2,
  Eye,
} from "lucide-react";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Field } from "@/components/onboarding/field";
import { formatPKR } from "@/lib/format";
import {
  getAvailableVariables,
  type TemplateCategory,
} from "@/lib/templates";
import { estimateSmsCost } from "@/lib/sms-cost";

type RecipientMode =
  | "single"
  | "single_class"
  | "single_section"
  | "all_parents"
  | "all_staff";

type Channel = "sms" | "whatsapp";
type SingleType = "guardian" | "staff" | "custom";

const MODES: {
  id: RecipientMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "single",
    label: "Single recipient",
    hint: "Guardian, staff, or custom number",
    icon: User,
  },
  {
    id: "single_class",
    label: "Single class",
    hint: "Primary guardians of every enrolled student",
    icon: GraduationCap,
  },
  {
    id: "single_section",
    label: "Single section",
    hint: "Primary guardians of one section",
    icon: Users,
  },
  {
    id: "all_parents",
    label: "All parents in branch",
    hint: "Every primary guardian, branch-wide",
    icon: Building2,
  },
  {
    id: "all_staff",
    label: "All staff in branch",
    hint: "Every active staff member",
    icon: Briefcase,
  },
];

export function ComposeForm({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const [mode, setMode] = React.useState<RecipientMode>("single");
  const [singleType, setSingleType] = React.useState<SingleType>("guardian");
  const [singleGuardianId, setSingleGuardianId] = React.useState<string>("");
  const [singleStaffId, setSingleStaffId] = React.useState<string>("");
  const [customPhone, setCustomPhone] = React.useState("");
  const [customName, setCustomName] = React.useState("");
  const [classId, setClassId] = React.useState("");
  const [sectionId, setSectionId] = React.useState("");
  const [channel, setChannel] = React.useState<Channel>("sms");
  const [body, setBody] = React.useState("");
  const [templateId, setTemplateId] = React.useState<string>("");
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false);

  const bodyRef = React.useRef<HTMLTextAreaElement | null>(null);

  const guardiansList = trpc.guardian.list.useQuery(undefined, {
    enabled: mode === "single" && singleType === "guardian",
  });
  const staffList = trpc.staff.list.useQuery(
    { branchId },
    { enabled: mode === "single" && singleType === "staff" },
  );
  const classList = trpc.class.listForBranch.useQuery(
    { branchId },
    {
      enabled:
        mode === "single_class" || mode === "single_section",
    },
  );
  const templatesList = trpc.messageTemplate.list.useQuery(
    { branchId, includeInactive: false },
    { enabled: canManage },
  );

  // Reset section when class changes.
  React.useEffect(() => {
    setSectionId("");
  }, [classId]);

  // Apply template body when picked.
  function applyTemplate(id: string) {
    setTemplateId(id);
    if (!id) return;
    const tpl = templatesList.data?.find((t) => t.id === id);
    if (tpl) setBody(tpl.bodyTemplate);
  }

  // Recipient count for cost preview.
  const recipientCount = useRecipientCount({
    mode,
    branchId,
    classId,
    sectionId,
    singleType,
    singleGuardianId,
    singleStaffId,
    customPhone,
  });

  const perMsgCost =
    channel === "sms" ? estimateSmsCost(body || " ") : 1;
  const totalCost = recipientCount * perMsgCost;

  const sendDirect = trpc.communication.sendDirect.useMutation();
  const sendToClass = trpc.communication.sendToClass.useMutation();
  const sendToSection = trpc.communication.sendToSection.useMutation();
  const sendToAllParents = trpc.communication.sendToAllParents.useMutation();
  const sendToAllStaff = trpc.communication.sendToAllStaff.useMutation();

  function insertVariable(varName: string) {
    const el = bodyRef.current;
    if (!el) {
      setBody((b) => b + ` {{${varName}}}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = `${body.slice(0, start)}{{${varName}}}${body.slice(end)}`;
    setBody(next);
    queueMicrotask(() => {
      el.focus();
      const cursor = start + `{{${varName}}}`.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  // Recipient validation for the submit button.
  const canSubmit = React.useMemo(() => {
    if (!canManage) return false;
    if (body.trim().length === 0) return false;
    if (mode === "single") {
      if (singleType === "guardian") return !!singleGuardianId;
      if (singleType === "staff") return !!singleStaffId;
      return customPhone.trim().length > 0;
    }
    if (mode === "single_class") return !!classId;
    if (mode === "single_section") return !!sectionId;
    return true;
  }, [
    canManage,
    body,
    mode,
    singleType,
    singleGuardianId,
    singleStaffId,
    customPhone,
    classId,
    sectionId,
  ]);

  async function onConfirmedSubmit() {
    setConfirmOpen(false);
    try {
      let result: {
        totalQueued: number;
        sent: number;
        failed: number;
        consoleLogged: number;
        totalEstimatedCost: number;
      };
      if (mode === "single") {
        result = await sendDirect.mutateAsync({
          branchId,
          channel,
          recipients: [
            singleType === "guardian"
              ? { type: "guardian", id: singleGuardianId }
              : singleType === "staff"
                ? { type: "staff", id: singleStaffId }
                : {
                    type: "custom",
                    phone: customPhone,
                    name: customName || undefined,
                  },
          ],
          body,
          templateId: templateId || undefined,
        });
      } else if (mode === "single_class") {
        result = await sendToClass.mutateAsync({
          classId,
          channel,
          body,
          templateId: templateId || undefined,
        });
      } else if (mode === "single_section") {
        result = await sendToSection.mutateAsync({
          sectionId,
          channel,
          body,
          templateId: templateId || undefined,
        });
      } else if (mode === "all_parents") {
        result = await sendToAllParents.mutateAsync({
          branchId,
          channel,
          body,
          templateId: templateId || undefined,
        });
      } else {
        result = await sendToAllStaff.mutateAsync({
          branchId,
          channel,
          body,
          templateId: templateId || undefined,
        });
      }
      const dispatched = result.sent + result.consoleLogged;
      toast.success(
        `Dispatched ${dispatched}/${result.totalQueued}.${
          result.failed > 0 ? ` ${result.failed} failed.` : ""
        }`,
      );
      await utils.communication.listMessages.invalidate();
      await utils.communication.getMessageStats.invalidate();
      // Reset content but preserve mode + channel choices.
      setBody("");
      setTemplateId("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Send failed.");
    }
  }

  if (!canManage) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        You don't have permission to send messages.
      </p>
    );
  }

  // Variables panel — derived from the currently selected template's
  // category, falling back to "general".
  const templateCategory =
    (templatesList.data?.find((t) => t.id === templateId)
      ?.category as TemplateCategory | undefined) ?? "general";
  const availableVars = getAvailableVariables(templateCategory);

  const segmentLength = /[^\x00-\x7F]/.test(body) ? 70 : 160;
  const segmentCount =
    body.length === 0 ? 0 : Math.ceil(body.length / segmentLength);

  return (
    <div className="grid gap-4">
      <section className="rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Recipients
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => {
            const isActive = m.id === mode;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={cn(
                  "flex flex-col rounded-lg border px-3 py-2 text-left text-xs transition",
                  isActive
                    ? "border-primary-600 bg-primary-50 text-primary-700"
                    : "border-border-soft bg-card hover:border-primary-300",
                )}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <m.icon className="size-4" />
                  {m.label}
                </span>
                <span className="mt-0.5 text-[11px] text-muted-foreground">
                  {m.hint}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3">
          {mode === "single" && (
            <div className="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
              <select
                value={singleType}
                onChange={(e) => setSingleType(e.target.value as SingleType)}
                className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="guardian">Guardian</option>
                <option value="staff">Staff</option>
                <option value="custom">Custom number</option>
              </select>
              {singleType === "guardian" && (
                <select
                  value={singleGuardianId}
                  onChange={(e) => setSingleGuardianId(e.target.value)}
                  className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
                  disabled={guardiansList.isLoading}
                >
                  <option value="">Pick a guardian…</option>
                  {(guardiansList.data ?? []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.firstName} {g.lastName} · {g.phonePrimary}
                    </option>
                  ))}
                </select>
              )}
              {singleType === "staff" && (
                <select
                  value={singleStaffId}
                  onChange={(e) => setSingleStaffId(e.target.value)}
                  className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
                  disabled={staffList.isLoading}
                >
                  <option value="">Pick staff…</option>
                  {(staffList.data ?? []).map((row) => (
                    <option key={row.staff.id} value={row.staff.id}>
                      {row.staff.firstName} {row.staff.lastName} ·{" "}
                      {row.staff.phonePrimary ?? "(no phone)"}
                    </option>
                  ))}
                </select>
              )}
              {singleType === "custom" && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                    placeholder="03001234567 or +923001234567"
                  />
                  <Input
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Name (optional)"
                  />
                </div>
              )}
            </div>
          )}
          {mode === "single_class" && (
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
              disabled={classList.isLoading}
            >
              <option value="">Pick a class…</option>
              {(classList.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {mode === "single_section" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="">Pick a class…</option>
                {(classList.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
                disabled={!classId}
              >
                <option value="">
                  {!classId ? "Pick class first" : "Pick a section…"}
                </option>
                {classId &&
                  (classList.data ?? [])
                    .find((c) => c.id === classId)
                    ?.sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
              </select>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Channel
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <ChannelButton
            active={channel === "sms"}
            onClick={() => setChannel("sms")}
            icon={MessageSquare}
            label="SMS"
            hint="Reaches everyone · ~Rs 2.5 per 160-char segment"
          />
          <ChannelButton
            active={channel === "whatsapp"}
            onClick={() => setChannel("whatsapp")}
            icon={AtSign}
            label="WhatsApp"
            hint="Cheaper (~Rs 1) · recipient must have WhatsApp"
          />
        </div>
      </section>

      <section className="rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <header className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Message
          </h2>
          <select
            value={templateId}
            onChange={(e) => applyTemplate(e.target.value)}
            className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs"
          >
            <option value="">— Use template —</option>
            {(templatesList.data ?? [])
              .filter(
                (t) =>
                  t.channel === channel ||
                  t.channel === "multi",
              )
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </header>

        <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <Field label="Body">
              <textarea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={7}
                maxLength={5000}
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                placeholder="Type your message. Click variables on the right to insert {{placeholders}}."
              />
            </Field>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {body.length} chars · {segmentCount} SMS segment
              {segmentCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="rounded-lg border border-border-soft bg-background-subtle/50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Available variables
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {availableVars.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => insertVariable(v)}
                  className="rounded-full border border-border-soft bg-card px-2 py-0.5 font-mono text-[10px] text-primary-700 transition hover:border-primary-300 hover:bg-primary-50"
                >
                  {`{{${v}}}`}
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => setPreviewOpen(true)}
              disabled={body.trim().length === 0}
            >
              <Eye className="size-3" /> Preview
            </Button>
          </div>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold tabular-nums text-foreground">
            {recipientCount}
          </span>{" "}
          recipient{recipientCount === 1 ? "" : "s"} ×{" "}
          {formatPKR(perMsgCost, { withDecimals: true })} ={" "}
          <span className="font-semibold text-foreground">
            {formatPKR(totalCost, { withDecimals: true })}
          </span>
        </p>
        <Button
          variant="action"
          onClick={() => setConfirmOpen(true)}
          disabled={
            !canSubmit ||
            sendDirect.isPending ||
            sendToClass.isPending ||
            sendToSection.isPending ||
            sendToAllParents.isPending ||
            sendToAllStaff.isPending
          }
        >
          {(sendDirect.isPending ||
            sendToClass.isPending ||
            sendToSection.isPending ||
            sendToAllParents.isPending ||
            sendToAllStaff.isPending) ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          Send message
        </Button>
      </footer>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Send to {recipientCount} recipient
              {recipientCount === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Estimated cost {formatPKR(totalCost, { withDecimals: true })}.
              {recipientCount === 0
                ? " No recipients resolved — the send will be a no-op."
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmedSubmit}>
              Send
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        body={body}
        category={templateCategory}
      />
    </div>
  );
}

function ChannelButton({
  active,
  onClick,
  icon: Icon,
  label,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-2 text-left transition",
        active
          ? "border-primary-600 bg-primary-50 text-primary-700"
          : "border-border-soft bg-card hover:border-primary-300",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
      </div>
    </button>
  );
}

function PreviewDialog({
  open,
  onOpenChange,
  body,
  category,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  body: string;
  category: TemplateCategory;
}) {
  const preview = trpc.messageTemplate.previewBody.useQuery(
    { body, category },
    { enabled: open && body.trim().length > 0 },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Message preview</DialogTitle>
          <DialogDescription>
            Variables filled with sample data so you can spot any
            unresolved placeholders.
          </DialogDescription>
        </DialogHeader>
        {preview.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="rounded-lg border border-border-soft bg-background-subtle p-3 text-sm whitespace-pre-wrap text-foreground">
            {preview.data?.body ?? body}
          </div>
        )}
        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button variant="action" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Recipient counter — calls the cheapest endpoint per mode to surface
// an accurate count before send. Skipped (returns 0) when the picked
// IDs aren't ready yet.
function useRecipientCount(opts: {
  mode: RecipientMode;
  branchId: string;
  classId: string;
  sectionId: string;
  singleType: SingleType;
  singleGuardianId: string;
  singleStaffId: string;
  customPhone: string;
}): number {
  const studentsByBranch = trpc.student.list.useQuery(
    { branchId: opts.branchId, status: "enrolled" },
    { enabled: opts.mode === "all_parents" },
  );
  const staffByBranch = trpc.staff.list.useQuery(
    { branchId: opts.branchId, employmentStatus: "active" },
    { enabled: opts.mode === "all_staff" },
  );
  const classMembers = trpc.student.list.useQuery(
    {
      branchId: opts.branchId,
      classId: opts.classId,
      status: "enrolled",
    },
    {
      enabled:
        opts.mode === "single_class" && !!opts.classId,
    },
  );
  const sectionMembers = trpc.student.list.useQuery(
    {
      branchId: opts.branchId,
      sectionId: opts.sectionId,
      status: "enrolled",
    },
    {
      enabled:
        opts.mode === "single_section" && !!opts.sectionId,
    },
  );

  if (opts.mode === "single") {
    if (opts.singleType === "guardian")
      return opts.singleGuardianId ? 1 : 0;
    if (opts.singleType === "staff") return opts.singleStaffId ? 1 : 0;
    return opts.customPhone.trim().length > 0 ? 1 : 0;
  }
  if (opts.mode === "single_class")
    return classMembers.data?.rows?.length ?? classMembers.data?.total ?? 0;
  if (opts.mode === "single_section")
    return (
      sectionMembers.data?.rows?.length ??
      sectionMembers.data?.total ??
      0
    );
  if (opts.mode === "all_parents")
    return (
      studentsByBranch.data?.rows?.length ??
      studentsByBranch.data?.total ??
      0
    );
  if (opts.mode === "all_staff") return staffByBranch.data?.length ?? 0;
  return 0;
}
