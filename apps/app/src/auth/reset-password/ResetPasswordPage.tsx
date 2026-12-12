import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@repo/ui/components/field";
import { FormInput } from "../../components/FormInput";
import { SubmitButton } from "../../components/SubmitButton";
import { apiFetch, clearAuthToken, extractErrorMessage } from "../api-client";
import { AuthHeading, AuthLayout } from "../layout/AuthLayout";
import { StatusMessage } from "../../components/StatusMessage";
import { TextLink } from "../../components/TextLink";

const MIN_PASSWORD_LENGTH = 8;
const INVALID_LINK_MESSAGE =
  "This password reset link is invalid or has expired.";
const GENERIC_ERROR = "Unable to reset your password. Please try again.";
const MISMATCH_ERROR = "Passwords do not match.";
const SHORT_PASSWORD_ERROR = "Use at least 8 characters.";

type SubmitStatus = "idle" | "submitting";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(token === null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (token === null) {
      setLinkInvalid(true);
      return;
    }

    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(SHORT_PASSWORD_ERROR);
      return;
    }
    if (password !== confirmPassword) {
      setError(MISMATCH_ERROR);
      return;
    }

    setError(null);
    setStatus("submitting");

    try {
      const response = await apiFetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirmPassword }),
      });

      if (response.status === 410) {
        setLinkInvalid(true);
        setStatus("idle");
        return;
      }
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        setError(extractErrorMessage(body) ?? GENERIC_ERROR);
        setStatus("idle");
        return;
      }

      clearAuthToken();
      navigate("/auth/sign-in");
    } catch {
      setError(GENERIC_ERROR);
      setStatus("idle");
    }
  }

  return (
    <AuthLayout>
      <AuthHeading
        title="Reset password"
        description={
          linkInvalid
            ? undefined
            : "Choose a new password. Signing in again will be required on every device."
        }
      />

      {linkInvalid ? (
        <div className="flex flex-col gap-6">
          <StatusMessage tone="error">{INVALID_LINK_MESSAGE}</StatusMessage>
          <div className="flex flex-col gap-3 text-sm">
            <TextLink to="/auth/forgot-password" className="self-start">
              Request a new link
            </TextLink>
            <TextLink to="/auth/sign-in" className="self-start">
              Back to sign in
            </TextLink>
          </div>
        </div>
      ) : (
        <>
          <form onSubmit={(event) => void handleSubmit(event)}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="password">New password</FieldLabel>
                <FormInput
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  aria-describedby={
                    error === null
                      ? "password-hint"
                      : "password-hint form-error"
                  }
                  required
                />
                <FieldDescription id="password-hint">
                  Use at least 8 characters.
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="confirmPassword">
                  Confirm password
                </FieldLabel>
                <FormInput
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  aria-describedby={error === null ? undefined : "form-error"}
                  required
                />
              </Field>

              {error !== null && (
                <StatusMessage tone="error" id="form-error">
                  {error}
                </StatusMessage>
              )}

              <SubmitButton
                pending={status === "submitting"}
                pendingLabel="Resetting password…"
              >
                Reset password
              </SubmitButton>
            </FieldGroup>
          </form>
          <p className="mt-8 text-sm">
            <TextLink to="/auth/sign-in">Back to sign in</TextLink>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
