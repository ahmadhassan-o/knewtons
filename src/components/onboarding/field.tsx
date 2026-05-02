// Form field wrapper used by every wizard step. Renders the label, an
// optional hint, the input slot, and an error line. Keeps the visual rhythm
// consistent across steps without each form having to re-implement it.
import { Label } from "@/components/ui/label";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <Label>{label}</Label>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
      {error && <p className="text-xs text-danger-fg">{error}</p>}
    </div>
  );
}
