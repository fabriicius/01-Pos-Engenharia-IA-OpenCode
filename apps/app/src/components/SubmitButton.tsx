import type { ReactNode } from "react";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";

interface SubmitButtonProps {
  pending: boolean;
  pendingLabel: string;
  children: ReactNode;
}

/**
 * Full-width primary submit. While pending it keeps the native `disabled`
 * attribute and swaps in the page's in-flight label beside a decorative spinner.
 */
export function SubmitButton({
  pending,
  pendingLabel,
  children,
}: SubmitButtonProps) {
  return (
    <Button
      type="submit"
      disabled={pending}
      className="h-11 w-full text-[0.9375rem]"
    >
      {pending && (
        <Spinner
          role={undefined}
          aria-label={undefined}
          aria-hidden="true"
          data-icon="inline-start"
        />
      )}
      {pending ? pendingLabel : children}
    </Button>
  );
}
