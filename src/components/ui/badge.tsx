import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5 whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-brand/10 text-brand",
        secondary: "border-transparent bg-surface text-muted",
        success: "border-transparent bg-success/10 text-[#0E8A57]",
        warning: "border-transparent bg-warning/15 text-[#A96A0B]",
        danger: "border-transparent bg-danger/10 text-[#B91C1C]",
        dark: "border-transparent bg-brand-deep text-white",
        yellow: "border-transparent bg-brand-yellow text-brand-deep",
        outline: "border-border bg-white text-ink",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
