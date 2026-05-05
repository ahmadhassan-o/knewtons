// Devices tab. CRUD for attendance scanners + a one-time API key
// reveal modal so the operator can copy the secret before it's hashed.
"use client";
import * as React from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Plus,
  Cpu,
  Fingerprint,
  Radio,
  QrCode,
  MoreHorizontal,
  RefreshCw,
  PowerOff,
  Power,
  Pencil,
  Copy,
  Check,
  AlertTriangle,
  Trash2,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Field } from "@/components/onboarding/field";

type DeviceType = "biometric" | "rfid" | "qr_scanner";

const TYPE_LABELS: Record<DeviceType, string> = {
  biometric: "Biometric",
  rfid: "RFID",
  qr_scanner: "QR Scanner",
};

const TYPE_ICONS: Record<DeviceType, React.ComponentType<{ className?: string }>> = {
  biometric: Fingerprint,
  rfid: Radio,
  qr_scanner: QrCode,
};

export function DevicesTab({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const utils = trpc.useUtils();
  const list = trpc.attendance.listDevices.useQuery({ branchId });
  const create = trpc.attendance.createDevice.useMutation();
  const updateDevice = trpc.attendance.updateDevice.useMutation();
  const regenerate = trpc.attendance.regenerateDeviceApiKey.useMutation();
  const deleteDevice = trpc.attendance.deleteDevice.useMutation();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [revealedKey, setRevealedKey] = React.useState<{
    deviceName: string;
    apiKey: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState<{
    id: string;
    name: string;
  } | null>(null);

  async function refresh() {
    await utils.attendance.listDevices.invalidate({ branchId });
  }

  async function onCreate(values: {
    name: string;
    deviceType: DeviceType;
    deviceIdentifier: string;
  }) {
    try {
      const res = await create.mutateAsync({
        branchId,
        name: values.name,
        deviceType: values.deviceType,
        deviceIdentifier: values.deviceIdentifier || undefined,
      });
      toast.success("Device added.");
      setCreateOpen(false);
      setRevealedKey({ deviceName: res.device.name, apiKey: res.apiKey });
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add device.");
    }
  }

  async function onToggleActive(id: string, current: boolean) {
    try {
      await updateDevice.mutateAsync({ id, isActive: !current });
      toast.success(current ? "Device deactivated." : "Device activated.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update.");
    }
  }

  async function onRegenerate(id: string, name: string) {
    try {
      const res = await regenerate.mutateAsync({ id });
      toast.success("New API key generated.");
      setRevealedKey({ deviceName: name, apiKey: res.apiKey });
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not regenerate.");
    }
  }

  async function onDelete(id: string) {
    try {
      await deleteDevice.mutateAsync({ id });
      toast.success("Device removed.");
      setConfirmDelete(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove device.");
    }
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
        <Cpu className="mx-auto size-8 text-tertiary-foreground" />
        <p className="mt-3 text-sm text-muted-foreground">
          Only branch admins can manage attendance devices.
        </p>
      </div>
    );
  }

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Attendance devices
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Biometric, RFID, and QR scanners that auto-mark attendance.
          </p>
        </div>
        <Button variant="action" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" /> Add device
        </Button>
      </header>

      {list.isLoading ? (
        <div className="mt-5">
          <Skeleton className="h-32 rounded-xl" />
        </div>
      ) : !list.data || list.data.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-border-soft bg-card p-10 text-center">
          <Cpu className="mx-auto size-8 text-tertiary-foreground" />
          <h3 className="mt-3 text-base font-semibold text-foreground">
            No devices yet
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Add a biometric or RFID scanner to start auto-marking.
          </p>
          <Button
            variant="action"
            className="mt-4"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" /> Add device
          </Button>
        </div>
      ) : (
        <section className="mt-5 overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border-soft bg-background-subtle text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Name</th>
                  <th className="px-3 py-3 text-left font-semibold">Type</th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Identifier
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">
                    Last synced
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((d) => {
                  const Icon = TYPE_ICONS[d.deviceType as DeviceType];
                  return (
                    <tr
                      key={d.id}
                      className="border-b border-border-soft last:border-b-0 transition hover:bg-primary-50/30"
                    >
                      <td className="px-5 py-3 align-middle">
                        <div className="flex items-center gap-2">
                          <Icon className="size-4 text-primary-700" />
                          <span className="font-medium text-foreground">
                            {d.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 align-middle text-muted-foreground">
                        {TYPE_LABELS[d.deviceType as DeviceType]}
                      </td>
                      <td className="px-3 py-3 align-middle font-mono text-xs text-muted-foreground">
                        {d.deviceIdentifier ?? "—"}
                      </td>
                      <td className="px-3 py-3 align-middle text-muted-foreground">
                        {d.lastSyncedAt
                          ? format(d.lastSyncedAt, "MMM d, yyyy HH:mm")
                          : "Never"}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset",
                            d.isActive
                              ? "bg-success-bg text-success-fg ring-success/20"
                              : "bg-background-subtle text-muted-foreground ring-border-soft",
                          )}
                        >
                          {d.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right align-middle">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm">
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => onRegenerate(d.id, d.name)}
                            >
                              <RefreshCw className="mr-2 size-4" /> Regenerate
                              API key
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => onToggleActive(d.id, d.isActive)}
                            >
                              {d.isActive ? (
                                <>
                                  <PowerOff className="mr-2 size-4" /> Deactivate
                                </>
                              ) : (
                                <>
                                  <Power className="mr-2 size-4" /> Activate
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() =>
                                setConfirmDelete({ id: d.id, name: d.name })
                              }
                              className="text-danger-fg"
                            >
                              <Trash2 className="mr-2 size-4" /> Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <CreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreate={onCreate}
        isPending={create.isPending}
      />

      {revealedKey && (
        <KeyRevealDialog
          open={!!revealedKey}
          onOpenChange={(next) => {
            if (!next) setRevealedKey(null);
          }}
          deviceName={revealedKey.deviceName}
          apiKey={revealedKey.apiKey}
        />
      )}

      <AlertDialog
        open={!!confirmDelete}
        onOpenChange={(next) => {
          if (!next) setConfirmDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {confirmDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The device will stop posting attendance. Any past records it
              marked are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger-fg"
              onClick={() => confirmDelete && onDelete(confirmDelete.id)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CreateDialog({
  open,
  onOpenChange,
  onCreate,
  isPending,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onCreate: (v: {
    name: string;
    deviceType: DeviceType;
    deviceIdentifier: string;
  }) => Promise<void> | void;
  isPending: boolean;
}) {
  const [name, setName] = React.useState("");
  const [deviceType, setDeviceType] = React.useState<DeviceType>("biometric");
  const [deviceIdentifier, setDeviceIdentifier] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setName("");
      setDeviceType("biometric");
      setDeviceIdentifier("");
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add attendance device</DialogTitle>
          <DialogDescription>
            We'll generate a one-time API key your device uses to post
            scans to /api/attendance/scan.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Name">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Main Gate Biometric"
            />
          </Field>
          <Field label="Type">
            <div className="grid grid-cols-3 gap-2">
              {(["biometric", "rfid", "qr_scanner"] as const).map((t) => {
                const Icon = TYPE_ICONS[t];
                const active = deviceType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDeviceType(t)}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-lg border px-3 py-3 text-xs font-medium transition",
                      active
                        ? "border-primary-600 bg-primary-50 text-primary-700"
                        : "border-border-soft bg-card text-muted-foreground hover:border-primary-300",
                    )}
                  >
                    <Icon className="size-4" />
                    {TYPE_LABELS[t]}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Device identifier" hint="Optional, vendor-specific">
            <Input
              value={deviceIdentifier}
              onChange={(e) => setDeviceIdentifier(e.target.value)}
              placeholder="ZK-IFACE302-001"
            />
          </Field>
        </div>
        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="action"
            onClick={() =>
              onCreate({ name, deviceType, deviceIdentifier })
            }
            disabled={isPending || name.trim().length === 0}
          >
            Add device + generate key
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function KeyRevealDialog({
  open,
  onOpenChange,
  deviceName,
  apiKey,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  deviceName: string;
  apiKey: string;
}) {
  const [copied, setCopied] = React.useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(apiKey);
      setCopied(true);
      toast.success("API key copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy — select the text and copy manually.");
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-2 inline-flex size-10 items-center justify-center rounded-full bg-warning-bg text-warning-fg">
            <AlertTriangle className="size-5" />
          </div>
          <DialogTitle>Save this API key now</DialogTitle>
          <DialogDescription>
            This is the only time you'll see the key for{" "}
            <strong className="text-foreground">{deviceName}</strong>. Copy it
            into your device's configuration before closing.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-border-soft bg-background-subtle p-4">
          <p className="select-all break-all font-mono text-sm text-foreground">
            {apiKey}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Send the key as <code>Authorization: Bearer …</code> in your scanner's
          POST to <code>/api/attendance/scan</code>.
        </p>
        <DialogFooter className="-mx-5 -mb-5 border-t border-border-soft px-5 py-3">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            I've saved it
          </Button>
          <Button variant="action" onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Copy key"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Placate the linter for the rarely-used Pencil icon.
void Pencil;
