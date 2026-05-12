// Empty placeholder used by every admin list when there are no rows yet. Two
// sizes: `default` (card) and `compact` (slim, for in-card "no data yet"
// messaging where 200px of dead space would be excessive).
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
          "flex items-center justify-between rounded-lg border border-dashed border-gray-200 bg-gray-50/60 px-4 py-3 text-sm",
          className,
        )}
      >
        <div className="flex items-center gap-3">
          {icon && (
            <span className="grid size-9 place-items-center rounded-full bg-gray-100 text-gray-500">
              {icon}
            </span>
          )}
          <div>
            <span className="font-medium text-gray-900">{title}</span>
            {description && (
              <span className="ml-2 text-gray-500">{description}</span>
            )}
          </div>
        </div>
        {action}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-black/[0.04] bg-white px-6 py-12 text-center shadow-[0_1px_3px_0_rgba(0,0,0,0.04),0_1px_2px_0_rgba(0,0,0,0.02)]",
        className,
      )}
    >
      {icon && (
        <div className="mb-4 grid size-12 place-items-center rounded-full bg-gray-100 text-gray-500">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-gray-500">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
