// Combined branding panel for /settings/branding. Owns three fields —
// primary colour, accent colour, logo — and persists them via the
// single institution.updateBranding tRPC procedure so the form is
// atomic. Logo upload still flows through /api/upload/logo (which
// already enforces tenant + permission); the returned path is passed
// straight into updateBranding alongside the colour picks.
"use client";
import * as React from "react";
import { toast } from "sonner";
import {
  Loader2,
  RotateCcw,
  Check,
  ImagePlus,
  Trash2,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsSection } from "./section";

const DEFAULT_PRIMARY = "#5955d1";
const DEFAULT_ACCENT = "#ffb547";

const PRIMARY_PRESETS = [
  { label: "Knewtons violet", hex: "#5955d1" },
  { label: "Moss", hex: "#3d4a35" },
  { label: "Burgundy", hex: "#8e1f3a" },
  { label: "Teal", hex: "#0f766e" },
  { label: "Navy", hex: "#1e3a8a" },
  { label: "Charcoal", hex: "#1f2937" },
];

const ACCENT_PRESETS = [
  { label: "Knewtons amber", hex: "#ffb547" },
  { label: "Coral", hex: "#fb7185" },
  { label: "Lime", hex: "#65a30d" },
  { label: "Sky", hex: "#0ea5e9" },
  { label: "Rose", hex: "#e11d48" },
  { label: "Slate", hex: "#475569" },
];

const ACCEPT = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

function normaliseHex(value: string): string | null {
  const cleaned = value.trim().replace(/^#/, "").toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(cleaned)) return null;
  return `#${cleaned}`;
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function BrandingPanel({
  institutionId,
  institutionName,
  initialPrimary,
  initialAccent,
  initialLogoUrl,
}: {
  institutionId: string;
  institutionName: string;
  initialPrimary: string | null;
  initialAccent: string | null;
  initialLogoUrl: string | null;
}) {
  const utils = trpc.useUtils();
  const update = trpc.institution.updateBranding.useMutation();

  const [primary, setPrimary] = React.useState<string>(
    initialPrimary ?? DEFAULT_PRIMARY,
  );
  const [primaryDraft, setPrimaryDraft] = React.useState<string>(primary);
  const [accent, setAccent] = React.useState<string>(
    initialAccent ?? DEFAULT_ACCENT,
  );
  const [accentDraft, setAccentDraft] = React.useState<string>(accent);
  const [logoUrl, setLogoUrl] = React.useState<string | null>(initialLogoUrl);
  const [error, setError] = React.useState<string | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const colorsDirty =
    primary !== (initialPrimary ?? DEFAULT_PRIMARY) ||
    accent !== (initialAccent ?? DEFAULT_ACCENT);

  async function uploadFile(file: File) {
    if (!ACCEPT.includes(file.type)) {
      toast.error("Use a PNG, JPG, or WEBP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("File exceeds 2 MB.");
      return;
    }
    setIsUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("institutionId", institutionId);
      const res = await fetch("/api/upload/logo", { method: "POST", body: fd });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(body?.error ?? `Upload failed (${res.status})`);
      }
      const { url } = (await res.json()) as { url: string };
      await update.mutateAsync({ logoUrl: url });
      setLogoUrl(url);
      await utils.institution.getMine.invalidate();
      toast.success("Logo updated.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  }

  async function removeLogo() {
    setIsUploading(true);
    try {
      await update.mutateAsync({ logoUrl: null });
      setLogoUrl(null);
      await utils.institution.getMine.invalidate();
      toast.success("Logo removed.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove logo");
    } finally {
      setIsUploading(false);
    }
  }

  async function saveColors() {
    setError(null);
    const np = normaliseHex(primary);
    const na = normaliseHex(accent);
    if (!np || !na) {
      setError("Both colours must be 6-digit hex (e.g. #5955d1)");
      return;
    }
    try {
      await update.mutateAsync({
        primaryColorOverride: np,
        accentColorOverride: na,
      });
      await utils.institution.getMine.invalidate();
      toast.success("Brand colours saved.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  }

  async function resetColors() {
    try {
      await update.mutateAsync({
        primaryColorOverride: null,
        accentColorOverride: null,
      });
      await utils.institution.getMine.invalidate();
      setPrimary(DEFAULT_PRIMARY);
      setPrimaryDraft(DEFAULT_PRIMARY);
      setAccent(DEFAULT_ACCENT);
      setAccentDraft(DEFAULT_ACCENT);
      toast.success("Reverted to Knewtons defaults.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reset failed");
    }
  }

  return (
    <div className="grid gap-5">
      <SettingsSection
        title="Logo"
        description="PNG, JPG, or WEBP. Max 2 MB. Square works best — used in the sidebar and on result cards."
      >
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-soft bg-primary-100 text-2xl font-bold text-primary-700">
            {logoUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={logoUrl}
                alt="Institution logo"
                className="size-full object-cover"
              />
            ) : (
              initialsOf(institutionName)
            )}
          </div>

          <div className="flex-1">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void uploadFile(file);
              }}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-xl border border-dashed bg-background-subtle px-5 py-6 text-center text-sm transition",
                isDragging
                  ? "border-primary-600 bg-primary-50"
                  : "border-border-soft hover:border-primary-200 hover:bg-primary-50/40",
                isUploading && "pointer-events-none opacity-60",
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT.join(",")}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadFile(file);
                  e.target.value = "";
                }}
                disabled={isUploading}
              />
              <span className="flex flex-col items-center gap-2 text-muted-foreground">
                {isUploading ? (
                  <>
                    <Loader2 className="size-5 animate-spin text-primary-600" />
                    <span>Uploading…</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="size-5 text-primary-600" />
                    <span>
                      <span className="font-medium text-primary-700">
                        Click to upload
                      </span>{" "}
                      or drag and drop
                    </span>
                  </>
                )}
              </span>
            </label>

            {logoUrl && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2 text-danger-fg hover:bg-danger-bg"
                disabled={isUploading}
                onClick={removeLogo}
              >
                <Trash2 className="size-3.5" /> Remove logo
              </Button>
            )}
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Brand colours"
        description="Primary drives buttons, headings, and the active sidebar pill. Accent is the warm highlight used on CTAs."
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={update.isPending || (!initialPrimary && !initialAccent)}
              onClick={resetColors}
            >
              <RotateCcw className="size-3.5" /> Reset to defaults
            </Button>
            <Button
              variant="action"
              disabled={!colorsDirty || update.isPending}
              onClick={saveColors}
            >
              {update.isPending && <Loader2 className="size-4 animate-spin" />}
              {update.isPending ? "Saving…" : "Save colours"}
            </Button>
          </>
        }
      >
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <div className="grid gap-6">
            <ColorPicker
              label="Primary"
              presets={PRIMARY_PRESETS}
              color={primary}
              draft={primaryDraft}
              defaultHex={DEFAULT_PRIMARY}
              onPick={(hex) => {
                setPrimary(hex);
                setPrimaryDraft(hex);
                setError(null);
              }}
              onDraft={(value) => {
                setPrimaryDraft(value);
                const n = normaliseHex(value);
                if (n) {
                  setPrimary(n);
                  setError(null);
                }
              }}
            />
            <ColorPicker
              label="Accent"
              presets={ACCENT_PRESETS}
              color={accent}
              draft={accentDraft}
              defaultHex={DEFAULT_ACCENT}
              onPick={(hex) => {
                setAccent(hex);
                setAccentDraft(hex);
                setError(null);
              }}
              onDraft={(value) => {
                setAccentDraft(value);
                const n = normaliseHex(value);
                if (n) {
                  setAccent(n);
                  setError(null);
                }
              }}
            />
            {error && <p className="text-xs text-danger-fg">{error}</p>}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Live preview
            </p>
            <div className="mt-2 rounded-xl border border-border-soft bg-background-subtle p-4">
              <p
                className="text-xs uppercase tracking-[0.12em]"
                style={{ color: primary }}
              >
                Voucher · result card
              </p>
              <p className="mt-1 text-sm font-bold text-foreground">
                {institutionName || "Your school name"}
              </p>
              <button
                type="button"
                className="mt-3 inline-flex items-center justify-center rounded-md px-3 py-1.5 text-xs font-medium text-white transition"
                style={{ backgroundColor: primary }}
              >
                Print voucher
              </button>
              <button
                type="button"
                className="ml-1.5 inline-flex items-center justify-center rounded-md px-3 py-1.5 text-xs font-semibold transition"
                style={{ backgroundColor: accent, color: "#1f2937" }}
              >
                Upgrade
              </button>
            </div>
          </div>
        </div>
      </SettingsSection>
    </div>
  );
}

function ColorPicker({
  label,
  presets,
  color,
  draft,
  defaultHex,
  onPick,
  onDraft,
}: {
  label: string;
  presets: { label: string; hex: string }[];
  color: string;
  draft: string;
  defaultHex: string;
  onPick: (hex: string) => void;
  onDraft: (value: string) => void;
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <div className="mt-2 grid grid-cols-6 gap-2 sm:grid-cols-8">
        {presets.map((p) => {
          const active = color.toLowerCase() === p.hex.toLowerCase();
          return (
            <button
              key={p.hex}
              type="button"
              title={p.label}
              aria-label={p.label}
              onClick={() => onPick(p.hex)}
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
      <div className="mt-2 flex items-center gap-2">
        <label
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg ring-1 ring-foreground/10"
          style={{ backgroundColor: normaliseHex(draft) ?? defaultHex }}
        >
          <input
            type="color"
            value={normaliseHex(draft) ?? defaultHex}
            onChange={(e) => onPick(e.target.value)}
            className="sr-only"
            aria-label={`${label} colour picker`}
          />
        </label>
        <Input
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          placeholder={defaultHex}
          className="font-mono"
        />
      </div>
    </div>
  );
}
