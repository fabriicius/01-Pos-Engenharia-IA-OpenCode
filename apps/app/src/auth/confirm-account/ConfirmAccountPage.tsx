import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { apiFetch, setAuthToken } from "../api-client";
import { AuthHeading, AuthLayout } from "../layout/AuthLayout";
import { StatusMessage } from "../../components/StatusMessage";
import { TextLink } from "../../components/TextLink";

const INVALID_LINK_MESSAGE =
  "This confirmation link is invalid or has expired.";
const GENERIC_ERROR = "Unable to confirm your account. Please try again.";

type ConfirmStatus = "loading" | "invalid" | "error";

function readAccessToken(body: unknown): string | null {
  if (
    typeof body === "object" &&
    body !== null &&
    "accessToken" in body &&
    typeof body.accessToken === "string"
  ) {
    return body.accessToken;
  }
  return null;
}

export function ConfirmAccountPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  const [status, setStatus] = useState<ConfirmStatus>(
    token === null ? "invalid" : "loading",
  );
  const started = useRef(false);

  const confirmAccount = useCallback(async (): Promise<void> => {
    if (token === null) {
      setStatus("invalid");
      return;
    }

    setStatus("loading");
    try {
      const response = await apiFetch("/api/v1/auth/confirm-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      if (response.status === 410) {
        setStatus("invalid");
        return;
      }
      if (!response.ok) {
        setStatus("error");
        return;
      }

      const accessToken = readAccessToken(
        await response.json().catch(() => null),
      );
      if (accessToken === null) {
        setStatus("error");
        return;
      }

      setAuthToken(accessToken);
      navigate("/app/home");
    } catch {
      setStatus("error");
    }
  }, [token, navigate]);

  useEffect(() => {
    if (token === null || started.current) {
      return;
    }
    started.current = true;
    void confirmAccount();
  }, [token, confirmAccount]);

  return (
    <AuthLayout>
      <AuthHeading title="Confirm account" />

      {status === "loading" && (
        <p
          role="status"
          className="flex items-center gap-3 text-[0.9375rem] text-muted-foreground"
        >
          <Spinner role={undefined} aria-label={undefined} aria-hidden="true" />
          Confirming your account…
        </p>
      )}

      {status === "invalid" && (
        <div className="flex flex-col gap-6">
          <StatusMessage tone="error">{INVALID_LINK_MESSAGE}</StatusMessage>
          <p className="text-sm">
            <TextLink to="/auth/sign-up">Create an account</TextLink>
          </p>
        </div>
      )}

      {status === "error" && (
        <div className="flex flex-col gap-6">
          <StatusMessage tone="error">{GENERIC_ERROR}</StatusMessage>
          <Button
            type="button"
            variant="outline"
            className="h-11 self-start px-5"
            onClick={() => void confirmAccount()}
          >
            Try again
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
