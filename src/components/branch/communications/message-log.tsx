// Message log with filters + pagination. Click a row → open a detail
// dialog that shows the full body + provider response. Failed rows
// expose a Retry action.
"use client";
import * as React from "react";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  History,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  RefreshCw,
  Eye,
  MessageSquare,
  AtSign,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatPKR } from "@/lib/format";

const PAGE_SIZE = 50;

const STATUS_TINTS: Record<string, string> = {
  queued: "bg-warning-bg text-warning-fg ring-warning/20",
  sent: "bg-info-bg text-info-fg ring-info/20",
  delivered: "bg-success-bg text-success-fg ring-success/20",
  failed: "bg-danger-bg text-danger-fg ring-danger/20",
  console_logged: "bg-background-subtle text-muted-foreground ring-border-soft",
};

const TRIGGER_LABELS: Record<string, string> = {
  manual: "Manual",
  auto_fee_reminder: "Auto · Fee",
  auto_absence_alert: "Auto · Absence",
  auto_result_published: "Auto · Result",
  auto_welcome: "Auto · Welcome",
};

function isoDays(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

type Row = {
  id: string;
  channel: "sms" | "whatsapp";
  recipientName: string | null;
  recipientPhone: string;
  body: string;
  status: "queued" | "sent" | "delivered" | "failed" | "console_logged";
  providerMessageId: string | null;
  errorMessage: string | null;
  triggeredBy: string | null;
  costEstimate: string | null;
  createdAt: Date;
  sentAt: Date | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
};

export function MessageLog({ branchId }: { branchId: string }) {
  const utils = trpc.useUtils();
  const [channel, setChannel] = React.useState<string>("");
  const [status, setStatus] = React.useState<string>("");
  const [fromDate, setFromDate] = React.useState(isoDays(-30));
  const [toDate, setToDate] = React.useState(isoDays(0));
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(0);
  const [viewing, setViewing] = React.useState<Row | null>(null);

  const list = trpc.communication.listMessages.useQuery({
    branchId,
    channel: (channel || undefined) as "sms" | "whatsapp" | undefined,
    status: (status || undefined) as
      | "queued"
      | "sent"
      | "delivered"
      | "failed"
      | "console_logged"
      | undefined,
    fromDate: fromDate ? new Date(fromDate) : undefined,
    toDate: toDate ? new Date(toDate + "T23:59:59") : undefined,
    search: search.trim() || undefined,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });

  const retry = trpc.communication.retryFailedMessage.useMutation();

  React.useEffect(() => {
    setPage(0);
  }, [channel, status, fromDate, toDate, search]);

  async function onRetry(messageId: string) {
    try {
      const res = await retry.mutateAsync({ messageId });
      toast.success(`Retried — status ${res.status}.`);
      await utils.communication.listMessages.invalidate();
      await utils.communication.getMessageStats.invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Retry failed.");
    }
  }

  const totalPages = Math.max(
    1,
    Math.ceil((list.data?.totalCount ?? 0) / PAGE_SIZE),
  );

  return (
    <div>
      <div className="grid gap-3 rounded-xl border border-border-soft bg-card p-4 shadow-[0_1px_0_rgba(20,26,16,0.03)] sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Channel
          </label>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            <option value="sms">SMS</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">All</option>
            <option value="queued">Queued</option>
            <option value="sent">Sent</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
            <option value="console_logged">Console</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            From
          </label>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            To
          </label>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Search
          </label>
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Phone / name / body"
            className="mt-1"
          />
        </div>
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
        {list.isLoading ? (
          <div className="p-5">
            <Skeleton className="h-32 rounded-lg" />
          </div>
        ) : !list.data || list.data.rows.length === 0 ? (
          <div className="p-10 text-center">
            <History className="mx-auto size-8 text-tertiary-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              No messages match this view.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">When</th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Channel
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Recipient
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">Body</th>
                  <th className="px-3 py-3 text-left font-semibold">Status</th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Triggered
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">Cost</th>
                  <th className="px-5 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                  >
                    <td
                      className="px-5 py-2 align-middle text-muted-foreground"
                      title={format(row.createdAt, "PPpp")}
                    >
                      {formatDistanceToNow(row.createdAt, { addSuffix: true })}
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                          row.channel === "sms"
                            ? "bg-info-bg text-info-fg ring-info/20"
                            : "bg-success-bg text-success-fg ring-success/20",
                        )}
                      >
                        {row.channel === "sms" ? (
                          <MessageSquare className="size-3" />
                        ) : (
                          <AtSign className="size-3" />
                        )}
                        {row.channel}
                      </span>
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <p className="text-foreground">
                        {row.recipientName ?? "—"}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {row.recipientPhone}
                      </p>
                    </td>
                    <td className="px-3 py-2 align-middle text-muted-foreground">
                      <span className="line-clamp-1 max-w-[28ch]">
                        {row.body}
                      </span>
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                          STATUS_TINTS[row.status],
                        )}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 align-middle text-muted-foreground">
                      {row.triggeredBy
                        ? TRIGGER_LABELS[row.triggeredBy] ?? row.triggeredBy
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-right align-middle tabular-nums text-muted-foreground">
                      {row.costEstimate
                        ? formatPKR(Number(row.costEstimate), {
                            withDecimals: true,
                          })
                        : "—"}
                    </td>
                    <td className="px-5 py-2 text-right align-middle">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm">
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => setViewing(row)}
                          >
                            <Eye className="mr-2 size-4" /> View
                          </DropdownMenuItem>
                          {row.status === "failed" && (
                            <DropdownMenuItem
                              onClick={() => onRetry(row.id)}
                            >
                              <RefreshCw className="mr-2 size-4" /> Retry
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {list.data && list.data.totalCount > PAGE_SIZE && (
          <footer className="flex items-center justify-between border-t border-border-soft bg-background-subtle/40 px-5 py-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Page {page + 1} of {totalPages} · {list.data.totalCount} message
              {list.data.totalCount === 1 ? "" : "s"}
            </span>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                <ChevronLeft className="size-4" /> Prev
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setPage((p) => Math.min(totalPages - 1, p + 1))
                }
                disabled={page >= totalPages - 1}
              >
                Next <ChevronRight className="size-4" />
              </Button>
            </div>
          </footer>
        )}
      </section>

      {viewing && (
        <DetailDialog
          open={!!viewing}
          onOpenChange={(next) => {
            if (!next) setViewing(null);
          }}
          row={viewing}
        />
      )}
    </div>
  );
}

function DetailDialog({
  open,
  onOpenChange,
  row,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  row: Row;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Message detail</DialogTitle>
          <DialogDescription>
            Sent {format(row.createdAt, "PPpp")} ·{" "}
            <span className="capitalize">{row.channel}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <Detail label="To" value={row.recipientName ?? "—"} />
            <Detail label="Phone" value={row.recipientPhone} mono />
            <Detail label="Status" value={row.status} />
            <Detail
              label="Triggered"
              value={
                row.triggeredBy
                  ? TRIGGER_LABELS[row.triggeredBy] ?? row.triggeredBy
                  : "—"
              }
            />
            {row.providerMessageId && (
              <Detail
                label="Provider id"
                value={row.providerMessageId}
                mono
              />
            )}
            {row.relatedEntityType && (
              <Detail
                label="Related"
                value={`${row.relatedEntityType}${row.relatedEntityId ? `:${row.relatedEntityId.slice(-6)}` : ""}`}
              />
            )}
          </div>
          <div className="rounded-lg border border-border-soft bg-background-subtle p-3 text-sm whitespace-pre-wrap text-foreground">
            {row.body}
          </div>
          {row.errorMessage && (
            <div className="rounded-lg border border-danger/30 bg-danger-bg/40 p-3 text-xs text-danger-fg">
              <p className="font-semibold">Error</p>
              <p className="mt-1">{row.errorMessage}</p>
            </div>
          )}
        </div>
        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button variant="action" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Detail({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 text-foreground",
          mono ? "font-mono text-xs" : "text-sm",
        )}
      >
        {value}
      </p>
    </div>
  );
}
