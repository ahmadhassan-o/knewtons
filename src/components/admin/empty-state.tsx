// Empty placeholder used by every admin list when there are no rows yet.
// Optional action button is rendered inline; pass it as `action` when you want
// a "Create new …" CTA underneath the message.
import * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl bg-white px-6 py-12 text-center ring-1 ring-slate-200",
        className,
      )}
    >
      {icon && <div className="mb-4 text-indigo-600">{icon}</div>}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
