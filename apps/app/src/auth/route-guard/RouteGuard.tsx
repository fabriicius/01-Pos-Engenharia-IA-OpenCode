import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { apiFetch, hasAuthToken } from "../api-client";
import { StatusMessage } from "../../components/StatusMessage";
import { Wordmark } from "../../components/Wordmark";

/** Centered, branded frame for the session-check states. */
function GuardFrame({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 px-6">
      <Wordmark />
      <div className="flex w-full max-w-sm flex-col items-center gap-5">
        {children}
      </div>
    </main>
  );
}

type GuardState =
  "checking" | "authenticated" | "unauthenticated" | "unavailable";

export function RouteGuard({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GuardState>(() =>
    hasAuthToken() ? "checking" : "unauthenticated",
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hasAuthToken()) {
      return;
    }

    let cancelled = false;

    async function validate(): Promise<void> {
      try {
        const response = await apiFetch("/api/v1/auth/me");
        if (cancelled) {
          return;
        }
        if (response.status === 200) {
          setState("authenticated");
        } else if (response.status === 401) {
          // apiFetch clears the stored token on any 401, including a token
          // whose session version was replaced by a later sign-in or reset.
          setState("unauthenticated");
        } else {
          setState("unavailable");
        }
      } catch {
        if (!cancelled) {
          setState("unavailable");
        }
      }
    }

    void validate();

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === "unauthenticated") {
    return <Navigate to="/auth/sign-in" replace />;
  }

  if (state === "checking") {
    return (
      <GuardFrame>
        <p
          role="status"
          className="flex items-center gap-3 text-[0.9375rem] text-muted-foreground"
        >
          <Spinner role={undefined} aria-label={undefined} aria-hidden="true" />
          Checking your session…
        </p>
      </GuardFrame>
    );
  }

  if (state === "unavailable") {
    return (
      <GuardFrame>
        <StatusMessage tone="error">
          Unable to verify your session.
        </StatusMessage>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-6"
          onClick={() => {
            setState("checking");
            setAttempt((value) => value + 1);
          }}
        >
          Retry
        </Button>
      </GuardFrame>
    );
  }

  return <>{children}</>;
}
