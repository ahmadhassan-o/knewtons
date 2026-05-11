// Brand colour override. Six preset swatches + a free-text hex input.
// Live preview shows a button + label rendered with the chosen colour so
// the owner can sanity-check contrast against the surface foreground before
// saving. Clearing back to the indigo default is one click.
"use client";
import * as React from "react";
import { toast } from "sonner";
import { Loader2, RotateCcw, Check } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { SettingsSection } from "./section";

// Canonical brand presets — indigo is the platform default; the others are
// curated for institutions that want a closer match to their existing
// stationery. Hex values match what we'd CSS-variable-override in V2.
const PRESETS: { code: string; label: string; hex: string }[] = [
  { code: "indigo", label: "Indigo (default)", hex: "#4641bc" },
  { code: "moss", label: "Moss", hex: "#3d4a35" },
  { code: "burgundy", label: "Burgundy", hex: "#8e1f3a" },
  { code: "teal", label: "Teal", hex: "#0f766e" },
  { code: "charcoal", label: "Charcoal", hex: "#1f2937" },
  { code: "navy", label: "Navy", hex: "#1e3a8a" },
];

const DEFAULT_HEX = "#4641bc";

function normaliseHex(value: string): string | null {
  const cleaned = value.trim().replace(/^#/, "").toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(cleaned)) return null;
  return `#${cleaned}`;
}

export function BrandingForm({
  initialColor,
}: {
  initialColor: string | null;
}) {
  const utils = trpc.useUtils();
  const update = trpc.institution.update.useMutation();
  const [color, setColor] = React.useState<string>(initialColor ?? DEFAULT_HEX);
  const [draft, setDraft] = React.useState<string>(initialColor ?? DEFAULT_HEX);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const dirty = color !== (initialColor ?? DEFAULT_HEX);

  async function save() {
    setError(null);
    const normalised = normaliseHex(color);
    if (!normalised) {
      setError("Hex must be 6 digits, e.g. #4641bc");
      return;
    }
    setSubmitting(true);
    try {
      await update.mutateAsync({ primaryColorOverride: normalised });
      await utils.institution.getMine.invalidate();
      toast.success("Brand colour saved.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function reset() {
    setSubmitting(true);
    try {
      await update.mutateAsync({ primaryColorOverride: null });
      await utils.institution.getMine.invalidate();
      setColor(DEFAULT_HEX);
      setDraft(DEFAULT_HEX);
      toast.success("Reverted to Knewtons default.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reset failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SettingsSection
      title="Brand colour"
      description="Override the default indigo primary across vouchers and the parent portal."
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            disabled={submitting || !initialColor}
            onClick={reset}
          >
            <RotateCcw className="size-3.5" /> Reset to default
          </Button>
          <Button
            variant="action"
            disabled={!dirty || submitting}
            onClick={save}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? "Saving…" : "Save colour"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_240px]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Presets
          </p>
          <div className="mt-2 grid grid-cols-6 gap-2 sm:grid-cols-8">
            {PRESETS.map((p) => {
              const active = color.toLowerCase() === p.hex.toLowerCase();
              return (
                <button
                  key={p.code}
                  type="button"
                  title={p.label}
                  aria-label={p.label}
                  onClick={() => {
                    setColor(p.hex);
                    setDraft(p.hex);
                    setError(null);
                  }}
                  className={cn(
                    "relative grid size-9 place-items-center rounded-lg ring-1 ring-foreground/10 transition",
                    active && "ring-2 ring-primary-700 ring-offset-2 ring-offset-card",
                  )}
                  style={{ backgroundColor: p.hex }}
                >
                  {active && <Check className="size-4 text-white drop-shadow" />}
                </button>
              );
            })}
          </div>

          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Or custom hex
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span
              aria-hidden
              className="size-9 shrink-0 rounded-lg ring-1 ring-foreground/10"
              style={{ backgroundColor: normaliseHex(draft) ?? DEFAULT_HEX }}
            />
            <Input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                const n = normaliseHex(e.target.value);
                if (n) {
                  setColor(n);
                  setError(null);
                }
              }}
              placeholder="#4641bc"
              className="font-mono"
            />
          </div>
          {error && <p className="mt-1 text-xs text-danger-fg">{error}</p>}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Preview
          </p>
          <div className="mt-2 rounded-xl border border-border-soft bg-background-subtle p-4">
            <p className="text-xs uppercase tracking-[0.12em]" style={{ color }}>
              Voucher / Result card
            </p>
            <p className="mt-1 text-sm font-bold text-foreground">
              {/* simulate "Beaconhouse" */}
              Your School Name
            </p>
            <button
              type="button"
              className="mt-3 inline-flex items-center justify-center rounded-md px-3 py-1.5 text-xs font-medium text-white transition"
              style={{ backgroundColor: color }}
            >
              Print voucher
            </button>
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
