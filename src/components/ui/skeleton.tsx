// Loading skeleton — uses the km-shimmer keyframes from globals.css. Match the
// final content shape (height + width) so layout doesn't jump when data lands.
import * as React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("km-shimmer", className)} {...props} />;
}
