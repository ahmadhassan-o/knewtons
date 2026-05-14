// Drag-and-drop CSV picker. Doesn't parse — just hands the File up to
// the page, which owns the parse pipeline. Falls back to a hidden file
// input so the click handler works on mobile and in browsers without
// good drag-and-drop support.
"use client";
import * as React from "react";
import { FileUp, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

export function ImportDropzone({
  onFile,
  disabled,
}: {
  onFile: (file: File) => void;
  disabled?: boolean;
}) {
  const [dragOver, setDragOver] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0]!;
    onFile(file);
  }

  return (
    <div
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (disabled) return;
        e.preventDefault();
        setDragOver(false);
        handleFiles(e.dataTransfer.files);
      }}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition",
        dragOver
          ? "border-primary-600 bg-primary-50"
          : "border-border-soft bg-card hover:border-primary-300 hover:bg-background-subtle/40",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      <FileUp className="size-8 text-primary-700" />
      <p className="text-sm font-medium text-foreground">
        Drag a CSV file here, or click to browse
      </p>
      <p className="text-xs text-muted-foreground">
        Max 1 MB · UTF-8 encoded · first row should be headers
      </p>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) inputRef.current?.click();
        }}
        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary-800"
        disabled={disabled}
      >
        <Upload className="size-3" />
        Browse files
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
        disabled={disabled}
      />
    </div>
  );
}
