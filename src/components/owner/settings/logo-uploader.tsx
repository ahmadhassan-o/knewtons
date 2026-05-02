// Logo upload card. Drag-and-drop or click-to-browse. We POST a multipart
// form to /api/upload/logo (the route validates ownership + magic-byte
// sniffs the image), then call tRPC institution.updateLogo with the
// returned path. Both calls run inside a single mutation so the UI shows
// one loading state.
"use client";
import * as React from "react";
import { ImagePlus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SettingsSection } from "./section";

const ACCEPT = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

export function LogoUploader({
  institutionId,
  institutionName,
  initialLogoUrl,
}: {
  institutionId: string;
  institutionName: string;
  initialLogoUrl: string | null;
}) {
  const [logoUrl, setLogoUrl] = React.useState<string | null>(initialLogoUrl);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isUploading, setIsUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const updateLogo = trpc.institution.updateLogo.useMutation();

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
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Upload failed (${res.status})`);
      }
      const { url } = (await res.json()) as { url: string };
      await updateLogo.mutateAsync({ logoUrl: url });
      setLogoUrl(url);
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
      await updateLogo.mutateAsync({ logoUrl: null });
      setLogoUrl(null);
      toast.success("Logo removed.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove logo");
    } finally {
      setIsUploading(false);
    }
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

  return (
    <SettingsSection
      title="Logo"
      description="PNG, JPG, or WEBP. Max 2 MB. Square works best (it's used in the sidebar and on result cards)."
    >
      <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-soft bg-primary-100 text-2xl font-bold text-primary-700">
          {logoUrl ? (
            // Tenant uploads. The src is always our own /uploads/ path, so
            // next/image isn't strictly required — a plain <img> avoids the
            // remotePatterns dance.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Institution logo" className="size-full object-cover" />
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
                    <span className="font-medium text-primary-700">Click to upload</span>{" "}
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
  );
}
