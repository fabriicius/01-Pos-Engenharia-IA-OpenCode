import type { ComponentProps } from "react";
import { Link } from "react-router-dom";
import { cn } from "@repo/ui/lib/utils";

/** In-app navigation link styled with the accent token. */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "rounded-sm font-medium text-primary underline-offset-4 transition-colors hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none",
        className,
      )}
      {...props}
    />
  );
}
