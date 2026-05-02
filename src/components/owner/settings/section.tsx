// Section card used across the settings sub-pages. Title + optional
// description in the header, body slot, optional footer for save buttons.
// Keeps the visual rhythm consistent so we don't end up with each page
// inventing its own card chrome.
import * as React from "react";
import { cn } from "@/lib/utils";

export function SettingsSection({
  title,
  description,
  action,
  children,
  footer,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  /** Right-aligned slot in the header — typically a status badge. */
  action?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border-soft px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-foreground md:text-lg">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      <div className="px-5 py-5">{children}</div>
      {footer && (
        <footer className="flex items-center justify-end gap-2 border-t border-border-soft bg-background-subtle px-5 py-3">
          {footer}
        </footer>
      )}
    </section>
  );
}
