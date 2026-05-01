// Empty placeholder used by every admin list when there are no rows yet.
// Two sizes: `default` (large, full card) and `compact` (slim, for in-card
// "no data yet" messaging where 200px of dead space would be excessive).
import * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  icon,
  action,
  size = "default",
  className,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  size?: "default" | "compact";
  className?: string;
}) {
  if (size === "compact") {
    return (
      <div
        className={cn(
          "flex items-center justify-between rounded-lg border border-dashed border-border bg-muted px-4 py-3 text-sm",
          className,
        )}
      >
        <div className="flex items-center gap-3">
          {icon && <span className="text-primary-600">{icon}</span>}
          <div>
            <span className="font-medium text-slate-900">{title}</span>
            {description && <span className="ml-2 text-muted-foreground">{description}</span>}
          </div>
        </div>
        {action}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-border bg-background px-6 py-12 text-center",
        className,
      )}
    >
      {icon && <div className="mb-4 text-primary-600">{icon}</div>}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
