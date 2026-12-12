import type { ComponentProps } from "react";
import { Input } from "@repo/ui/components/input";
import { cn } from "@repo/ui/lib/utils";

/** Auth-sized text input (44px target) on top of the shared primitive. */
export function FormInput({
  className,
  ...props
}: ComponentProps<typeof Input>) {
  return (
    <Input
      className={cn(
        "h-11 px-3.5 text-[0.9375rem] hover:border-muted-foreground md:text-[0.9375rem] dark:bg-card",
        className,
      )}
      {...props}
    />
  );
}
