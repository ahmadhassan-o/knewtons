// Button variants for the indigo / amber system.
//   default  — brand bg, white text, hover lifts (subtle)
//   action   — brand bg, white text — primary CTA across the marketing/admin
//              surfaces. Lifts -1px on hover and scales 0.97 on press.
//   accent   — amber bg, ink text
//   outline  — transparent → brand bg + white text on hover (brand border)
//   secondary — alias for outline (kept so existing callers compile)
//   ghost    — transparent, brand text, brand-50 hover
//   destructive — danger
//   link     — brand text underline
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-700",
        action:
          "bg-action text-action-foreground hover:bg-action-hover shadow-[0_1px_0_rgba(0,0,0,0.04)]",
        accent:
          "bg-accent text-accent-foreground hover:bg-accent-hover",
        outline:
          "border-primary-600 bg-transparent text-primary-600 hover:bg-primary-600 hover:text-primary-foreground",
        secondary:
          "border-primary-600 bg-transparent text-primary-600 hover:bg-primary-600 hover:text-primary-foreground",
        ghost:
          "text-primary-600 hover:bg-primary-50 hover:text-primary-700",
        destructive:
          "bg-danger-bg text-danger-fg hover:bg-danger hover:text-white",
        link: "text-primary-600 underline-offset-4 hover:underline hover:translate-y-0",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-7 gap-1 rounded-md px-2 text-xs",
        sm: "h-8 gap-1 rounded-md px-2.5 text-[0.8rem]",
        lg: "h-11 gap-1.5 px-5 text-[0.95rem]",
        icon: "size-9",
        "icon-sm": "size-8 rounded-md",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
