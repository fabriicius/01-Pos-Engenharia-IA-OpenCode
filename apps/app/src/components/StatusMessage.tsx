import type { ReactNode } from "react";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { cn } from "@repo/ui/lib/utils";

interface StatusMessageProps {
  tone: "error" | "success";
  id?: string;
  children: ReactNode;
}

/**
 * Inline feedback. Errors are announced as `alert`, confirmations as
 * `status`; both pair the color with an icon and text.
 */
export function StatusMessage({ tone, id, children }: StatusMessageProps) {
  const Icon = tone === "error" ? CircleAlertIcon : CircleCheckIcon;
  return (
    <Alert
      id={id}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "px-3.5 py-3",
        tone === "error"
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : "border-success/40 bg-success/10 text-success",
      )}
    >
      <Icon aria-hidden="true" />
      <AlertDescription className="text-current">{children}</AlertDescription>
    </Alert>
  );
}
