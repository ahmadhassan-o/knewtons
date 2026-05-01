// Thin admin-styled wrapper around the shadcn Table primitives. Sets up the
// rounded card chrome + soft moss border that every admin list page uses.
import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";

export function DataTable({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border-soft bg-card shadow-[0_1px_0_rgba(20,26,16,0.03)]",
        className,
      )}
    >
      <Table>{children}</Table>
    </div>
  );
}

export { TableHeader, TableBody, TableRow, TableHead, TableCell };
