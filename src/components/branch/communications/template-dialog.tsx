// Template create/edit dialog. System templates render in read-only
// mode with a "Clone to edit" CTA — the only way to mutate a system
// template is to clone it first, which yields a tenant-owned editable
// copy.
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2, Eye, Copy } from "lucide-react";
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
import {
  getAvailableVariables,
  type TemplateCategory,
} from "@/lib/templates";

const CATEGORIES: { value: TemplateCategory; label: string }[] = [
  { value: "fee_reminder", label: "Fee reminder" },
  { value: "attendance_alert", label: "Attendance alert" },
  { value: "exam_result", label: "Exam result" },
  { value: "welcome", label: "Welcome" },
  { value: "general", label: "General" },
  { value: "custom", label: "Custom" },
];

type Channel = "sms" | "whatsapp" | "multi";
type Template = {
  id: string;
  name: string;
  category: TemplateCategory;
  channel: Channel;
  bodyTemplate: string;
  isSystem: boolean;
};

export function TemplateDialog({
  open,
  onOpenChange,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  initial?: Template | null;
  onSaved: () => Promise<void> | void;
}) {
  const utils = trpc.useUtils();
  const create = trpc.messageTemplate.create.useMutation();
  const update = trpc.messageTemplate.update.useMutation();
  const clone = trpc.messageTemplate.clone.useMutation();

  const [name, setName] = React.useState(initial?.name ?? "");
  const [category, setCategory] = React.useState<TemplateCategory>(
    initial?.category ?? "general",
  );
  const [channel, setChannel] = React.useState<Channel>(
    initial?.channel ?? "sms",
  );
  const [body, setBody] = React.useState(initial?.bodyTemplate ?? "");
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [cloneOpen, setCloneOpen] = React.useState(false);
  const [cloneName, setCloneName] = React.useState("");
  const bodyRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setCategory(initial?.category ?? "general");
    setChannel(initial?.channel ?? "sms");
    setBody(initial?.bodyTemplate ?? "");
  }, [open, initial?.id, initial?.name, initial?.category, initial?.channel, initial?.bodyTemplate]);

  const isSystem = !!initial?.isSystem;
  const isEdit = !!initial?.id;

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

  async function onSave() {
    try {
      if (isEdit && initial) {
        await update.mutateAsync({
          id: initial.id,
          name,
          category,
          channel,
          bodyTemplate: body,
        });
        toast.success("Template updated.");
      } else {
        await create.mutateAsync({
          name,
          category,
          channel,
          bodyTemplate: body,
        });
        toast.success("Template created.");
      }
      onOpenChange(false);
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    }
  }

  async function onClone() {
    if (!initial?.id) return;
    try {
      await clone.mutateAsync({
        id: initial.id,
        newName: cloneName.trim() || `${initial.name} (copy)`,
      });
      toast.success("Template cloned. Edit the new copy.");
      setCloneOpen(false);
      onOpenChange(false);
      await utils.messageTemplate.list.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not clone.");
    }
  }

  const availableVars = getAvailableVariables(category);
  const segmentLength = /[^\x00-\x7F]/.test(body) ? 70 : 160;
  const segmentCount =
    body.length === 0 ? 0 : Math.ceil(body.length / segmentLength);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? (isSystem ? "System template" : "Edit template") : "New template"}
            </DialogTitle>
            <DialogDescription>
              Use {`{{variable}}`} syntax for placeholders. Unknown vars
              stay as-is so typos are obvious.
            </DialogDescription>
          </DialogHeader>

          {isSystem && (
            <div className="rounded-lg border border-warning/40 bg-warning-bg/40 p-3 text-xs text-warning-fg">
              System defaults can't be edited directly. Clone to make a
              tenant-owned copy.
            </div>
          )}

          <div className="grid gap-4">
            <Field label="Name">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isSystem}
                placeholder="Custom Fee Reminder"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as TemplateCategory)
                  }
                  className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
                  disabled={isSystem}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Channel">
                <div className="grid grid-cols-3 gap-1.5">
                  {(["sms", "whatsapp", "multi"] as Channel[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setChannel(c)}
                      disabled={isSystem}
                      className={cn(
                        "rounded-lg border px-2 py-1.5 text-xs font-medium uppercase transition",
                        channel === c
                          ? "border-primary-600 bg-primary-50 text-primary-700"
                          : "border-border-soft bg-card text-muted-foreground hover:border-primary-300 disabled:hover:border-border-soft",
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </Field>
            </div>

            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
              <div>
                <Field label="Body">
                  <textarea
                    ref={bodyRef}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    rows={8}
                    maxLength={5000}
                    disabled={isSystem}
                    className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    placeholder="Dear {{parentName}}, {{studentName}}'s …"
                  />
                </Field>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {body.length} chars · {segmentCount} segment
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
                      disabled={isSystem}
                      className="rounded-full border border-border-soft bg-card px-2 py-0.5 font-mono text-[10px] text-primary-700 transition hover:border-primary-300 hover:bg-primary-50 disabled:opacity-50"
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
          </div>

          <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={create.isPending || update.isPending}
            >
              Cancel
            </Button>
            {isSystem ? (
              <Button
                variant="action"
                onClick={() => {
                  setCloneName(`${initial?.name ?? "Template"} (copy)`);
                  setCloneOpen(true);
                }}
              >
                <Copy className="size-4" /> Clone to edit
              </Button>
            ) : (
              <Button
                variant="action"
                onClick={onSave}
                disabled={
                  create.isPending ||
                  update.isPending ||
                  name.trim().length === 0 ||
                  body.trim().length === 0
                }
              >
                {(create.isPending || update.isPending) && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                {isEdit ? "Save changes" : "Create template"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        body={body}
        category={category}
      />

      <Dialog open={cloneOpen} onOpenChange={setCloneOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Clone template</DialogTitle>
            <DialogDescription>
              Pick a name for the editable copy.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={cloneName}
            onChange={(e) => setCloneName(e.target.value)}
            placeholder="My Fee Reminder"
          />
          <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
            <Button
              variant="ghost"
              onClick={() => setCloneOpen(false)}
              disabled={clone.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="action"
              onClick={onClone}
              disabled={clone.isPending || cloneName.trim().length === 0}
            >
              {clone.isPending && <Loader2 className="size-4 animate-spin" />}
              Clone
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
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
          <DialogTitle>Template preview</DialogTitle>
          <DialogDescription>
            Variables filled with sample data.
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
