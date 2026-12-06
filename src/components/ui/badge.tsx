import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5",
  {
    variants: {
      tone: {
        grey: "border-neutral-300 bg-neutral-100 text-neutral-800",
        blue: "border-blue-300 bg-blue-50 text-blue-800",
        amber: "border-amber-300 bg-amber-50 text-amber-900",
        green: "border-green-300 bg-green-50 text-green-800",
        red: "border-red-300 bg-red-50 text-red-800",
        dark: "border-neutral-700 bg-neutral-700 text-white",
        accent: "border-accent bg-accent/10 text-accent-dark",
      },
    },
    defaultVariants: { tone: "grey" },
  },
);

export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
