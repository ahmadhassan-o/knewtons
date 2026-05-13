// Photo input used by the admission form and the edit dialog. Two
// modes:
//   • detached (no studentId yet, e.g. new admission): the caller owns
//     the chosen-file state; we just show a thumbnail + file picker.
//     Pass `mode="select"`, `value` (data: URL or null), `onSelect(file
//     | null)`.
//   • attached (existing student): we upload directly via
//     /api/upload/student-photo and call trpc.student.updatePhoto to
//     persist. Pass `mode="upload"`, `studentId`, current `value`,
//     `onUploaded(url)` / `onRemoved()`.
"use client";
import * as React from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const ACCEPT = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_BYTES = 1 * 1024 * 1024;

function initialsOf(first: string | undefined, last: string | undefined) {
  const f = first?.trim()[0]?.toUpperCase() ?? "";
  const l = last?.trim()[0]?.toUpperCase() ?? "";
  return `${f}${l}` || "?";
}

type SelectProps = {
  mode: "select";
  value: string | null;
  firstName?: string;
  lastName?: string;
  onSelect: (file: File | null, preview: string | null) => void;
  disabled?: boolean;
};

type UploadProps = {
  mode: "upload";
  studentId: string;
  value: string | null;
  firstName?: string;
  lastName?: string;
  onChanged?: (url: string | null) => void | Promise<void>;
  disabled?: boolean;
};

export function StudentPhotoInput(props: SelectProps | UploadProps) {
  const [isWorking, setIsWorking] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();
  const update =
    props.mode === "upload"
      ? // eslint-disable-next-line react-hooks/rules-of-hooks
        trpc.student.updatePhoto.useMutation()
      : null;

  function validate(file: File): string | null {
    if (!ACCEPT.includes(file.type) && !file.type.startsWith("image/")) {
      return "Use a PNG, JPG, or WEBP image.";
    }
    if (file.size > MAX_BYTES) {
      return "Photo must be 1 MB or smaller.";
    }
    return null;
  }

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const err = validate(file);
    if (err) {
      toast.error(err);
      return;
    }

    if (props.mode === "select") {
      const preview = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      }).catch(() => null);
      props.onSelect(file, preview);
      return;
    }

    setIsWorking(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("studentId", props.studentId);
      const res = await fetch("/api/upload/student-photo", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(body?.error ?? `Upload failed (${res.status})`);
      }
      const { url } = (await res.json()) as { url: string };
      await update!.mutateAsync({ studentId: props.studentId, photoUrl: url });
      await utils.student.getById.invalidate({ id: props.studentId });
      await utils.student.list.invalidate();
      await props.onChanged?.(url);
      toast.success("Photo updated.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setIsWorking(false);
    }
  }

  async function handleRemove() {
    if (props.mode === "select") {
      props.onSelect(null, null);
      return;
    }
    setIsWorking(true);
    try {
      await update!.mutateAsync({ studentId: props.studentId, photoUrl: null });
      await utils.student.getById.invalidate({ id: props.studentId });
      await utils.student.list.invalidate();
      await props.onChanged?.(null);
      toast.success("Photo removed.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove");
    } finally {
      setIsWorking(false);
    }
  }

  const disabled = props.disabled || isWorking;
  const hasPhoto = !!props.value;

  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
      <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-soft bg-primary-100 text-xl font-bold text-primary-700">
        {hasPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={props.value!}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          initialsOf(props.firstName, props.lastName)
        )}
      </div>

      <div className="flex-1">
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT.join(",")}
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            {isWorking ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ImagePlus className="size-4" />
            )}
            {hasPhoto ? "Replace photo" : "Upload photo"}
          </Button>
          {hasPhoto && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={handleRemove}
              className={cn("text-danger-fg hover:bg-danger-bg")}
            >
              <Trash2 className="size-3.5" /> Remove
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          PNG, JPG, or WEBP. Max 1 MB. A square crop works best.
        </p>
      </div>
    </div>
  );
}
