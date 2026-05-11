// Notification settings — four cards for the four automated triggers.
// Each card edits its own subset of fields and saves independently.
// "Run reminders now" on the fee-reminder card hits
// communication.runFeeRemindersCron, which is the same procedure a
// nightly cron would call.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Receipt,
  CalendarX,
  GraduationCap,
  PartyPopper,
  Loader2,
  Eye,
  PlayCircle,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TemplateCategory } from "@/lib/templates";

type Channel = "sms" | "whatsapp";

export function SettingsTab({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  void branchId;
  const settings = trpc.notificationSettings.get.useQuery();
  if (!canManage) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        You don't have permission to manage automated triggers.
      </p>
    );
  }
  if (settings.isLoading) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    );
  }
  if (!settings.data) {
    return (
      <p className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center text-sm text-muted-foreground">
        Could not load settings.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <FeeReminderCard
        enabled={settings.data.feeReminderEnabled}
        daysBefore={settings.data.feeReminderDaysBefore}
        templateId={settings.data.feeReminderTemplateId}
        channel={settings.data.feeReminderChannel}
      />
      <AbsenceAlertCard
        enabled={settings.data.absenceAlertEnabled}
        templateId={settings.data.absenceAlertTemplateId}
        channel={settings.data.absenceAlertChannel}
      />
      <ResultPublishedCard
        enabled={settings.data.resultPublishedAlertEnabled}
        templateId={settings.data.resultPublishedTemplateId}
        channel={settings.data.resultPublishedChannel}
      />
      <WelcomeCard
        enabled={settings.data.welcomeEnabled}
        templateId={settings.data.welcomeTemplateId}
        channel={settings.data.welcomeChannel}
      />
    </div>
  );
}

function FeeReminderCard({
  enabled,
  daysBefore,
  templateId,
  channel,
}: {
  enabled: boolean;
  daysBefore: number;
  templateId: string | null;
  channel: Channel;
}) {
  const utils = trpc.useUtils();
  const update = trpc.notificationSettings.update.useMutation();
  const runNow = trpc.communication.runFeeRemindersCron.useMutation();
  const [local, setLocal] = React.useState({
    enabled,
    daysBefore,
    templateId: templateId ?? "",
    channel,
  });
  const [previewOpen, setPreviewOpen] = React.useState(false);

  React.useEffect(() => {
    setLocal({
      enabled,
      daysBefore,
      templateId: templateId ?? "",
      channel,
    });
  }, [enabled, daysBefore, templateId, channel]);

  async function onSave() {
    try {
      await update.mutateAsync({
        feeReminderEnabled: local.enabled,
        feeReminderDaysBefore: local.daysBefore,
        feeReminderTemplateId: local.templateId || null,
        feeReminderChannel: local.channel,
      });
      toast.success("Fee reminder settings saved.");
      await utils.notificationSettings.get.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }
  async function onRunNow() {
    try {
      const res = await runNow.mutateAsync({});
      toast.success(
        `Fee reminders run — ${res.remindersSent} sent across ${res.institutionsProcessed} institution(s).`,
      );
      await utils.communication.listMessages.invalidate();
      await utils.communication.getMessageStats.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Run failed.");
    }
  }

  return (
    <Card
      icon={Receipt}
      title="Fee reminders"
      hint="Reminds parents N days before a voucher's due date."
      enabled={local.enabled}
      onToggle={(v) => setLocal((s) => ({ ...s, enabled: v }))}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPreviewOpen(true)}
            disabled={!local.templateId}
          >
            <Eye className="size-3" /> Preview
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onRunNow}
            disabled={runNow.isPending || !local.enabled}
          >
            {runNow.isPending ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <PlayCircle className="size-3" />
            )}
            Run reminders now
          </Button>
          <SaveButton onClick={onSave} pending={update.isPending} />
        </div>
      }
    >
      {local.enabled && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label>Days before due</Label>
              <Input
                type="number"
                min={0}
                max={60}
                value={local.daysBefore}
                onChange={(e) =>
                  setLocal((s) => ({
                    ...s,
                    daysBefore: Number(e.target.value),
                  }))
                }
                className="mt-1"
              />
            </div>
            <ChannelPicker
              value={local.channel}
              onChange={(v) =>
                setLocal((s) => ({ ...s, channel: v, templateId: "" }))
              }
            />
            <TemplatePicker
              category="fee_reminder"
              channel={local.channel}
              value={local.templateId}
              onChange={(v) =>
                setLocal((s) => ({ ...s, templateId: v }))
              }
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            When enabled, parents are reminded daily at 8 AM PKT for
            upcoming/overdue fees. The reminder cron runs once per day on
            the server — manual &ldquo;Run now&rdquo; is for testing.
          </p>
          {previewOpen && (
            <PreviewDialog
              open={previewOpen}
              onOpenChange={setPreviewOpen}
              templateId={local.templateId}
            />
          )}
        </>
      )}
    </Card>
  );
}

function AbsenceAlertCard({
  enabled,
  templateId,
  channel,
}: {
  enabled: boolean;
  templateId: string | null;
  channel: Channel;
}) {
  const utils = trpc.useUtils();
  const update = trpc.notificationSettings.update.useMutation();
  const [local, setLocal] = React.useState({
    enabled,
    templateId: templateId ?? "",
    channel,
  });
  React.useEffect(() => {
    setLocal({ enabled, templateId: templateId ?? "", channel });
  }, [enabled, templateId, channel]);

  async function onSave() {
    try {
      await update.mutateAsync({
        absenceAlertEnabled: local.enabled,
        absenceAlertTemplateId: local.templateId || null,
        absenceAlertChannel: local.channel,
      });
      toast.success("Absence alert settings saved.");
      await utils.notificationSettings.get.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  return (
    <Card
      icon={CalendarX}
      title="Absence alerts"
      hint="Sent automatically when an attendance session is locked."
      enabled={local.enabled}
      onToggle={(v) => setLocal((s) => ({ ...s, enabled: v }))}
      footer={<SaveButton onClick={onSave} pending={update.isPending} />}
    >
      {local.enabled && (
        <div className="grid gap-3 sm:grid-cols-2">
          <ChannelPicker
            value={local.channel}
            onChange={(v) =>
              setLocal((s) => ({ ...s, channel: v, templateId: "" }))
            }
          />
          <TemplatePicker
            category="attendance_alert"
            channel={local.channel}
            value={local.templateId}
            onChange={(v) =>
              setLocal((s) => ({ ...s, templateId: v }))
            }
          />
        </div>
      )}
    </Card>
  );
}

function ResultPublishedCard({
  enabled,
  templateId,
  channel,
}: {
  enabled: boolean;
  templateId: string | null;
  channel: Channel;
}) {
  const utils = trpc.useUtils();
  const update = trpc.notificationSettings.update.useMutation();
  const [local, setLocal] = React.useState({
    enabled,
    templateId: templateId ?? "",
    channel,
  });
  React.useEffect(() => {
    setLocal({ enabled, templateId: templateId ?? "", channel });
  }, [enabled, templateId, channel]);

  async function onSave() {
    try {
      await update.mutateAsync({
        resultPublishedAlertEnabled: local.enabled,
        resultPublishedTemplateId: local.templateId || null,
        resultPublishedChannel: local.channel,
      });
      toast.success("Result alert settings saved.");
      await utils.notificationSettings.get.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  return (
    <Card
      icon={GraduationCap}
      title="Exam result published"
      hint="Sent automatically when exam results are published."
      enabled={local.enabled}
      onToggle={(v) => setLocal((s) => ({ ...s, enabled: v }))}
      footer={<SaveButton onClick={onSave} pending={update.isPending} />}
    >
      {local.enabled && (
        <div className="grid gap-3 sm:grid-cols-2">
          <ChannelPicker
            value={local.channel}
            onChange={(v) =>
              setLocal((s) => ({ ...s, channel: v, templateId: "" }))
            }
          />
          <TemplatePicker
            category="exam_result"
            channel={local.channel}
            value={local.templateId}
            onChange={(v) =>
              setLocal((s) => ({ ...s, templateId: v }))
            }
          />
        </div>
      )}
    </Card>
  );
}

function WelcomeCard({
  enabled,
  templateId,
  channel,
}: {
  enabled: boolean;
  templateId: string | null;
  channel: Channel;
}) {
  const utils = trpc.useUtils();
  const update = trpc.notificationSettings.update.useMutation();
  const [local, setLocal] = React.useState({
    enabled,
    templateId: templateId ?? "",
    channel,
  });
  React.useEffect(() => {
    setLocal({ enabled, templateId: templateId ?? "", channel });
  }, [enabled, templateId, channel]);

  async function onSave() {
    try {
      await update.mutateAsync({
        welcomeEnabled: local.enabled,
        welcomeTemplateId: local.templateId || null,
        welcomeChannel: local.channel,
      });
      toast.success("Welcome message settings saved.");
      await utils.notificationSettings.get.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  return (
    <Card
      icon={PartyPopper}
      title="Welcome message"
      hint="Sent automatically when a new student is admitted."
      enabled={local.enabled}
      onToggle={(v) => setLocal((s) => ({ ...s, enabled: v }))}
      footer={<SaveButton onClick={onSave} pending={update.isPending} />}
    >
      {local.enabled && (
        <div className="grid gap-3 sm:grid-cols-2">
          <ChannelPicker
            value={local.channel}
            onChange={(v) =>
              setLocal((s) => ({ ...s, channel: v, templateId: "" }))
            }
          />
          <TemplatePicker
            category="welcome"
            channel={local.channel}
            value={local.templateId}
            onChange={(v) =>
              setLocal((s) => ({ ...s, templateId: v }))
            }
          />
        </div>
      )}
    </Card>
  );
}

function Card({
  icon: Icon,
  title,
  hint,
  enabled,
  onToggle,
  children,
  footer,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  children?: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="grid size-9 place-items-center rounded-lg bg-primary-50 text-primary-700">
            <Icon className="size-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
          </div>
        </div>
        <Toggle value={enabled} onChange={onToggle} />
      </header>
      {children && <div className="mt-4">{children}</div>}
      <footer className="mt-4 flex justify-end border-t border-border-soft pt-3">
        {footer}
      </footer>
    </section>
  );
}

function Toggle({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={cn(
        "inline-flex h-5 w-10 shrink-0 items-center rounded-full transition",
        value ? "bg-primary-700" : "bg-border-soft",
      )}
      aria-pressed={value}
    >
      <span
        className={cn(
          "inline-block size-4 rounded-full bg-white shadow transition",
          value ? "ml-5" : "ml-0.5",
        )}
      />
    </button>
  );
}

function SaveButton({
  onClick,
  pending,
}: {
  onClick: () => void;
  pending: boolean;
}) {
  return (
    <Button variant="action" size="sm" onClick={onClick} disabled={pending}>
      {pending && <Loader2 className="size-3 animate-spin" />}
      Save
    </Button>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
      {children}
    </label>
  );
}

function ChannelPicker({
  value,
  onChange,
}: {
  value: Channel;
  onChange: (v: Channel) => void;
}) {
  return (
    <div>
      <Label>Channel</Label>
      <div className="mt-1 grid grid-cols-2 gap-1.5">
        {(["sms", "whatsapp"] as Channel[]).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium uppercase transition",
              value === c
                ? "border-primary-600 bg-primary-50 text-primary-700"
                : "border-border-soft bg-card text-muted-foreground hover:border-primary-300",
            )}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
}

function TemplatePicker({
  category,
  channel,
  value,
  onChange,
}: {
  category: TemplateCategory;
  channel: Channel;
  value: string;
  onChange: (v: string) => void;
}) {
  const templatesList = trpc.messageTemplate.list.useQuery({
    category,
    includeInactive: false,
  });
  const matching = (templatesList.data ?? []).filter(
    (t) => t.channel === channel || t.channel === "multi",
  );
  return (
    <div>
      <Label>Template</Label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
      >
        <option value="">— Pick a template —</option>
        {matching.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
            {t.isSystem ? " (system)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

function PreviewDialog({
  open,
  onOpenChange,
  templateId,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  templateId: string;
}) {
  const preview = trpc.messageTemplate.previewWithSampleData.useQuery(
    { id: templateId },
    { enabled: open && !!templateId },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Template preview</DialogTitle>
          <DialogDescription>
            Sample data interpolation.
          </DialogDescription>
        </DialogHeader>
        {preview.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="rounded-lg border border-border-soft bg-background-subtle p-3 text-sm whitespace-pre-wrap text-foreground">
            {preview.data?.body ?? "No preview."}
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
