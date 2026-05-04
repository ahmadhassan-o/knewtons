// Send-feedback modal. Type selector → context-aware fields → optional
// screenshots + video link → submit. Auto-captures pageUrl + userAgent
// at submit time so the admin gets reproduction context.
//
// Design notes:
//   - Type selector: three cards horizontally; selected gets moss border
//     + moss-50 bg, the others stay neutral.
//   - Severity radios appear only when type='bug' (the only type the
//     server requires it for).
//   - Screenshots: each upload hits /api/upload/feedback in sequence so
//     the user sees progress; URL goes into the form's array.
//   - Video URL: client-side regex pre-validates Loom / YouTube; the
//     server enforces the same on submit.
"use client";
import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Loader2,
  Bug,
  Lightbulb,
  MessageSquare,
  ImagePlus,
  X,
  Video,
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
import { Field } from "@/components/onboarding/field";

const VIDEO_RE =
  /^https?:\/\/(?:[a-z0-9-]+\.)*(loom\.com|youtube\.com|youtu\.be)(?:\/|$)/i;

const formSchema = z
  .object({
    type: z.enum(["bug", "feature", "feedback"]),
    title: z.string().trim().min(3, "At least 3 characters").max(120),
    description: z.string().trim().min(10, "At least 10 characters").max(5000),
    severity: z.enum(["low", "medium", "high", "critical"]).optional(),
    screenshotUrls: z.array(z.string()).max(5).optional(),
    videoUrl: z
      .string()
      .trim()
      .optional()
      .refine(
        (v) => !v || VIDEO_RE.test(v),
        "Use a Loom or YouTube link",
      ),
  })
  .superRefine((val, ctx) => {
    if (val.type === "bug" && !val.severity) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pick a severity",
        path: ["severity"],
      });
    }
  });
type FormValues = z.input<typeof formSchema>;

const TYPE_OPTIONS = [
  {
    value: "bug" as const,
    icon: Bug,
    emoji: "🐛",
    title: "Bug",
    subtitle: "Something broken?",
    titlePlaceholder: "Brief summary of the bug",
    descriptionPlaceholder:
      "What did you do? What did you expect? What happened instead?",
  },
  {
    value: "feature" as const,
    icon: Lightbulb,
    emoji: "💡",
    title: "Feature",
    subtitle: "Idea to improve?",
    titlePlaceholder: "One-line idea",
    descriptionPlaceholder:
      "What problem would this solve? Who benefits? Any examples we should look at?",
  },
  {
    value: "feedback" as const,
    icon: MessageSquare,
    emoji: "💬",
    title: "Feedback",
    subtitle: "General thoughts?",
    titlePlaceholder: "What's on your mind?",
    descriptionPlaceholder: "Tell us what's working, what isn't, or anything else.",
  },
];

const SEVERITIES = ["low", "medium", "high", "critical"] as const;

export function FeedbackDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const submit = trpc.feedback.submit.useMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: "bug",
      title: "",
      description: "",
      severity: "medium",
      screenshotUrls: [],
      videoUrl: "",
    },
  });

  const watchedType = form.watch("type");
  const watchedScreenshots = (form.watch("screenshotUrls") ?? []) as string[];
  const meta = TYPE_OPTIONS.find((t) => t.value === watchedType) ?? TYPE_OPTIONS[0];

  // Per-image upload state. We don't push the URL until the upload
  // resolves, so the user always sees a real thumbnail (or an explicit
  // failure toast).
  const [uploading, setUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (open) {
      form.reset({
        type: "bug",
        title: "",
        description: "",
        severity: "medium",
        screenshotUrls: [],
        videoUrl: "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const current = (form.getValues("screenshotUrls") ?? []) as string[];
    const slotsLeft = 5 - current.length;
    if (slotsLeft <= 0) {
      toast.error("You can attach up to 5 screenshots.");
      return;
    }
    const accepted = Array.from(files).slice(0, slotsLeft);
    setUploading(true);
    try {
      const newUrls: string[] = [];
      for (const file of accepted) {
        if (file.size > 5 * 1024 * 1024) {
          toast.error(`${file.name} is over 5 MB. Skipping.`);
          continue;
        }
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/upload/feedback", {
          method: "POST",
          body: fd,
        });
        const json = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !json.url) {
          toast.error(json.error || `Upload failed for ${file.name}`);
          continue;
        }
        newUrls.push(json.url);
      }
      if (newUrls.length > 0) {
        form.setValue(
          "screenshotUrls",
          [...current, ...newUrls].slice(0, 5),
          { shouldValidate: true },
        );
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removeScreenshot(idx: number) {
    const current = (form.getValues("screenshotUrls") ?? []) as string[];
    form.setValue(
      "screenshotUrls",
      current.filter((_, i) => i !== idx),
      { shouldValidate: true },
    );
  }

  // Drag-and-drop wiring on the upload card. We toggle a boolean
  // class so the border lights up while the user hovers a file.
  const [dragOver, setDragOver] = React.useState(false);

  async function onSubmit(values: FormValues) {
    try {
      const result = await submit.mutateAsync({
        type: values.type,
        title: String(values.title),
        description: String(values.description),
        severity: values.type === "bug" ? values.severity : undefined,
        screenshotUrls:
          (values.screenshotUrls ?? []).length > 0
            ? (values.screenshotUrls as string[])
            : undefined,
        videoUrl: values.videoUrl ? String(values.videoUrl) : undefined,
        pageUrl:
          typeof window !== "undefined"
            ? window.location.href.slice(0, 2000)
            : undefined,
        userAgent:
          typeof navigator !== "undefined"
            ? navigator.userAgent.slice(0, 500)
            : undefined,
      });
      toast.success(
        `Thanks! We received your feedback. — Reference #${result.id.slice(-6).toUpperCase()}`,
      );
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Submission failed");
    }
  }

  const submitting = form.formState.isSubmitting || submit.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Send feedback</DialogTitle>
          <DialogDescription>
            Help us improve Knewtons. We read every submission.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1"
        >
          {/* Type selector */}
          <Controller
            control={form.control}
            name="type"
            render={({ field }) => (
              <div className="grid grid-cols-3 gap-2">
                {TYPE_OPTIONS.map((opt) => {
                  const active = field.value === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => field.onChange(opt.value)}
                      className={cn(
                        "rounded-xl border bg-card p-3 text-left transition",
                        active
                          ? "border-primary-600 bg-primary-50"
                          : "border-border-soft hover:border-primary-200 hover:bg-primary-50/40",
                      )}
                    >
                      <span className="text-lg" aria-hidden>
                        {opt.emoji}
                      </span>
                      <p
                        className={cn(
                          "mt-1 text-sm font-semibold",
                          active ? "text-primary-700" : "text-foreground",
                        )}
                      >
                        {opt.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {opt.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          />

          {/* Title */}
          <Field label="Title" error={form.formState.errors.title?.message}>
            <Input
              {...form.register("title")}
              placeholder={meta.titlePlaceholder}
              autoComplete="off"
              maxLength={120}
            />
          </Field>

          {/* Description */}
          <Field
            label="Description"
            error={form.formState.errors.description?.message}
          >
            <textarea
              {...form.register("description")}
              rows={4}
              maxLength={5000}
              placeholder={meta.descriptionPlaceholder}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </Field>

          {/* Severity (bugs only) */}
          {watchedType === "bug" && (
            <Field
              label="Severity"
              error={form.formState.errors.severity?.message}
            >
              <Controller
                control={form.control}
                name="severity"
                render={({ field }) => (
                  <div className="grid grid-cols-4 gap-1.5">
                    {SEVERITIES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => field.onChange(s)}
                        className={cn(
                          "rounded-lg border px-2 py-1.5 text-xs font-medium capitalize transition",
                          field.value === s
                            ? "border-primary-600 bg-primary-50 text-primary-700"
                            : "border-border-soft bg-card text-muted-foreground hover:border-primary-200",
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              />
            </Field>
          )}

          {/* Screenshots */}
          <Field
            label="Screenshots"
            hint={`${watchedScreenshots.length}/5`}
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed bg-background-subtle px-4 py-6 text-sm transition-colors",
                dragOver
                  ? "border-primary-600 bg-primary-50/60"
                  : "border-border-soft hover:border-primary-300",
              )}
            >
              {uploading ? (
                <>
                  <Loader2 className="size-4 animate-spin text-primary-700" />
                  <span className="text-muted-foreground">Uploading…</span>
                </>
              ) : (
                <>
                  <ImagePlus className="size-4 text-tertiary-foreground" />
                  <span className="text-muted-foreground">
                    Drag &amp; drop or click — JPG / PNG / WEBP, ≤ 5 MB
                  </span>
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                hidden
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </div>
            {watchedScreenshots.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {watchedScreenshots.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="group relative size-16 overflow-hidden rounded-lg ring-1 ring-border-soft"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt=""
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeScreenshot(idx)}
                      aria-label="Remove screenshot"
                      className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Field>

          {/* Video URL */}
          <Field
            label="Video link"
            hint="Loom or YouTube (optional)"
            error={form.formState.errors.videoUrl?.message}
          >
            <div className="relative">
              <Video className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-tertiary-foreground" />
              <Input
                {...form.register("videoUrl")}
                placeholder="https://www.loom.com/share/…"
                inputMode="url"
                className="pl-8"
              />
            </div>
          </Field>
        </form>

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            variant="action"
            disabled={submitting || uploading}
            onClick={form.handleSubmit(onSubmit)}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? "Sending…" : "Send feedback"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
