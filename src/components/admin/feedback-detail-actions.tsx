// Right-rail actions on the feedback detail page: status changer +
// admin-notes editor. Both call tRPC; the parent server page provides
// the initial data.
"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  STATUS_META,
  type FeedbackStatus,
} from "@/components/admin/feedback-badges";

const STATUS_ORDER: FeedbackStatus[] = [
  "new",
  "in_progress",
  "resolved",
  "wont_fix",
];

export function FeedbackDetailActions({
  id,
  initialStatus,
  initialNotes,
}: {
  id: string;
  initialStatus: FeedbackStatus;
  initialNotes: string;
}) {
  const router = useRouter();
  const updateStatus = trpc.feedback.updateStatus.useMutation();
  const updateNotes = trpc.feedback.updateNotes.useMutation();

  const [status, setStatus] = React.useState<FeedbackStatus>(initialStatus);
  const [notes, setNotes] = React.useState(initialNotes);
  const [savedNotes, setSavedNotes] = React.useState(initialNotes);

  // Keep local state in sync if the server payload changes (e.g. after
  // refresh post-mutation) — the parent re-renders this with new
  // initial values via a fresh `key` if it wants a hard reset.
  React.useEffect(() => {
    setStatus(initialStatus);
    setSavedNotes(initialNotes);
    setNotes(initialNotes);
  }, [initialStatus, initialNotes]);

  async function handleStatus(next: FeedbackStatus) {
    if (next === status) return;
    const previous = status;
    setStatus(next); // optimistic
    try {
      await updateStatus.mutateAsync({ id, status: next });
      toast.success(`Marked as ${STATUS_META[next].label.toLowerCase()}.`);
      // refresh the server-rendered metadata (resolved date / resolver
      // / sidebar badge count) — it's cheap and keeps the page honest.
      router.refresh();
    } catch (e) {
      setStatus(previous);
      toast.error(e instanceof Error ? e.message : "Status change failed");
    }
  }

  async function handleSaveNotes() {
    try {
      await updateNotes.mutateAsync({ id, adminNotes: notes });
      setSavedNotes(notes);
      toast.success("Notes saved.");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  const dirty = notes !== savedNotes;
  const savingNotes = updateNotes.isPending;
  const savingStatus = updateStatus.isPending;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <h3 className="text-sm font-semibold text-foreground">Status</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Move between states as you triage.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {STATUS_ORDER.map((s) => {
            const meta = STATUS_META[s];
            const active = s === status;
            return (
              <button
                key={s}
                type="button"
                onClick={() => handleStatus(s)}
                disabled={active || savingStatus}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-sm font-medium transition",
                  active
                    ? "cursor-default border-primary-600 bg-primary-50 text-primary-700"
                    : "border-border-soft bg-card text-foreground hover:border-primary-300 hover:bg-primary-50/40",
                  savingStatus && !active && "opacity-60",
                )}
                title={active ? "Current status" : `Move to ${meta.label}`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-admin bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        <h3 className="text-sm font-semibold text-foreground">Admin notes</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Internal context — not visible to the submitter.
        </p>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={6}
          maxLength={5000}
          placeholder="Triage notes, repro steps, owner, decision rationale…"
          className="mt-3 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[11px] text-tertiary-foreground">
            {notes.length}/5000
          </span>
          <Button
            variant="action"
            size="sm"
            onClick={handleSaveNotes}
            disabled={!dirty || savingNotes}
          >
            {savingNotes ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {savingNotes ? "Saving…" : "Save notes"}
          </Button>
        </div>
      </section>
    </div>
  );
}
