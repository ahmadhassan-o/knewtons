// Banner shown at the top of the owner + branch shells. Pulls
// announcement.listForUser, renders up to 3 cards, and animates each one
// out as the user clicks "Got it". Urgent announcements stay visible
// even after acknowledgement (the server filter already keeps them in
// the list when ack'd).
"use client";
import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Megaphone, AlertTriangle, X, ChevronDown } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

const MAX_VISIBLE = 3;

const PRIORITY_DOT: Record<string, string> = {
  low: "bg-tertiary-foreground",
  normal: "bg-info",
  high: "bg-warning",
  urgent: "bg-danger",
};

export function AnnouncementBanner() {
  const list = trpc.announcement.listForUser.useQuery();
  const ack = trpc.announcement.acknowledge.useMutation();
  const utils = trpc.useUtils();

  // Locally hide a card the moment the user clicks Got it — gives the
  // animation something to drive while the mutation finishes.
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  if (!list.data || list.data.length === 0) return null;

  const visible = list.data
    .filter((a) => !hidden.has(a.id))
    .slice(0, MAX_VISIBLE);
  if (visible.length === 0) return null;

  async function onAck(id: string) {
    setHidden((s) => {
      const next = new Set(s);
      next.add(id);
      return next;
    });
    try {
      await ack.mutateAsync({ announcementId: id });
      await utils.announcement.listForUser.invalidate();
    } catch {
      // If the ack fails, restore the card so the user can retry.
      setHidden((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  }

  function toggleExpand(id: string) {
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="grid gap-2 px-4 pt-3 sm:px-6">
      <AnimatePresence initial={false}>
        {visible.map((a) => {
          const isUrgent = a.priority === "urgent";
          const isExpanded = expanded.has(a.id);
          const excerpt =
            a.body.length > 120 && !isExpanded
              ? a.body.slice(0, 120).trimEnd() + "…"
              : a.body;
          return (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                "overflow-hidden rounded-xl border shadow-[0_1px_0_rgba(20,26,16,0.03)]",
                isUrgent
                  ? "border-danger/40 bg-danger-bg/30"
                  : a.priority === "high"
                    ? "border-warning/40 bg-warning-bg/30"
                    : "border-border-soft bg-card",
              )}
            >
              <div className="flex items-start gap-3 p-3">
                <span
                  className={cn(
                    "mt-1 inline-flex size-2 shrink-0 rounded-full",
                    PRIORITY_DOT[a.priority],
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {isUrgent && (
                        <AlertTriangle
                          className="mr-1 inline-block size-3.5 -translate-y-px text-danger-fg"
                          aria-hidden
                        />
                      )}
                      {!isUrgent && (
                        <Megaphone
                          className="mr-1 inline-block size-3.5 -translate-y-px text-muted-foreground"
                          aria-hidden
                        />
                      )}
                      {a.title}
                    </h3>
                    {!isUrgent && (
                      <button
                        type="button"
                        onClick={() => onAck(a.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 transition hover:bg-primary-100"
                      >
                        <X className="size-3" />
                        Got it
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                    {excerpt}
                  </p>
                  {a.body.length > 120 && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(a.id)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary-700 hover:underline"
                    >
                      <ChevronDown
                        className={cn(
                          "size-3 transition-transform",
                          isExpanded && "rotate-180",
                        )}
                      />
                      {isExpanded ? "Show less" : "Read more"}
                    </button>
                  )}
                  {isUrgent && (
                    <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-danger-fg">
                      Urgent · stays visible until expiry
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
