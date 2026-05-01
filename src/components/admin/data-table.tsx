// Thin admin-styled wrapper around the shadcn Table primitives. Just sets up
// the rounded card chrome + slate borders that every admin list page uses.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";

export function DataTable({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl bg-white ring-1 ring-slate-200 shadow-sm", className)}>
      <Table>{children}</Table>
    </div>
  );
}

export { TableHeader, TableBody, TableRow, TableHead, TableCell };
