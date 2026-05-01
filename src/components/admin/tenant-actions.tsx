// Action bar for the tenant detail page: extend trial, change plan, set
// status, impersonate. Each button opens a modal that fires the matching
// admin.* tRPC mutation, then reloads the page on success.
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUS_VALUES = ["active", "trialing", "past_due", "cancelled", "expired"] as const;

export function TenantActions({
  institutionId,
  institutionName,
  currentStatus,
  currentPlanCode,
  plans,
}: {
  institutionId: string;
  institutionName: string;
  currentStatus: string;
  currentPlanCode: string;
  plans: { code: string; name: string }[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <ExtendTrialDialog institutionId={institutionId} />
      <ChangePlanDialog institutionId={institutionId} currentPlanCode={currentPlanCode} plans={plans} />
      <SetStatusDialog institutionId={institutionId} currentStatus={currentStatus} />
      <ImpersonateButton institutionId={institutionId} institutionName={institutionName} />
    </div>
  );
}

function ExtendTrialDialog({ institutionId }: { institutionId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState("14");
  const mut = trpc.admin.extendTrial.useMutation({
    onSuccess: () => {
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Extend trial</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Extend trial</DialogTitle>
          <DialogDescription>Adds days to the trial end on both subscription and institution.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="days">Days to add</Label>
          <Input id="days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
        {mut.error && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {mut.error.message}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={mut.isPending || !Number(days)}
            onClick={() => mut.mutate({ institutionId, daysToAdd: Number(days) })}
          >
            {mut.isPending ? "Extending…" : "Extend"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChangePlanDialog({
  institutionId,
  currentPlanCode,
  plans,
}: {
  institutionId: string;
  currentPlanCode: string;
  plans: { code: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [planCode, setPlanCode] = useState(currentPlanCode);
  const [notes, setNotes] = useState("");
  const mut = trpc.admin.changePlan.useMutation({
    onSuccess: () => {
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Change plan</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change plan</DialogTitle>
          <DialogDescription>Resets the current period and updates the subscription.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="plan">Plan</Label>
            <Select value={planCode} onValueChange={setPlanCode}>
              <SelectTrigger id="plan">
                <SelectValue placeholder="Select a plan" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.code} value={p.code}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Input id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. paid via bank transfer 2026-05-15" />
          </div>
        </div>
        {mut.error && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {mut.error.message}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            variant="action"
            disabled={mut.isPending || !planCode}
            onClick={() => mut.mutate({ institutionId, planCode, notes: notes || undefined })}
          >
            {mut.isPending ? "Saving…" : "Change"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SetStatusDialog({ institutionId, currentStatus }: { institutionId: string; currentStatus: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<(typeof STATUS_VALUES)[number]>(
    (STATUS_VALUES as readonly string[]).includes(currentStatus)
      ? (currentStatus as (typeof STATUS_VALUES)[number])
      : "active",
  );
  const [notes, setNotes] = useState("");
  const mut = trpc.admin.setSubscriptionStatus.useMutation({
    onSuccess: () => {
      setOpen(false);
      router.refresh();
    },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Set status</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set subscription status</DialogTitle>
          <DialogDescription>Manual override. Mirrors to the institution row.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as (typeof STATUS_VALUES)[number])}>
              <SelectTrigger id="status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_VALUES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="status-notes">Notes (optional)</Label>
            <Input id="status-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        {mut.error && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {mut.error.message}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="action" disabled={mut.isPending} onClick={() => mut.mutate({ institutionId, status, notes: notes || undefined })}>
            {mut.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImpersonateButton({ institutionId, institutionName }: { institutionId: string; institutionName: string }) {
  const router = useRouter();
  const mut = trpc.admin.impersonate.useMutation({
    onSuccess: (data) => {
      router.push(data.redirectUrl);
      router.refresh();
    },
  });
  function start() {
    if (!confirm(`Impersonate ${institutionName}? Your session will view their data for 1 hour.`)) return;
    mut.mutate({ institutionId });
  }
  return (
    <Button variant="action" onClick={start} disabled={mut.isPending}>
      {mut.isPending ? "Starting…" : "Impersonate"}
    </Button>
  );
}
