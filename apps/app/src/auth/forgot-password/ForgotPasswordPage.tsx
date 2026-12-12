import { useState } from "react";
import type { FormEvent } from "react";
import { Field, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { FormInput } from "../../components/FormInput";
import { SubmitButton } from "../../components/SubmitButton";
import { apiFetch, extractErrorMessage } from "../api-client";
import { AuthHeading, AuthLayout } from "../layout/AuthLayout";
import { StatusMessage } from "../../components/StatusMessage";
import { TextLink } from "../../components/TextLink";

const GENERIC_SUCCESS =
  "If an account exists for that email, a password reset link has been sent.";
const GENERIC_ERROR = "Unable to send the link. Please try again.";

type SubmitStatus = "idle" | "submitting" | "success";

export function ForgotPasswordPage() {
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");

    setError(null);
    setStatus("submitting");

    try {
      const response = await apiFetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        setError(extractErrorMessage(body) ?? GENERIC_ERROR);
        setStatus("idle");
        return;
      }

      setStatus("success");
    } catch {
      setError(GENERIC_ERROR);
      setStatus("idle");
    }
  }

  return (
    <AuthLayout>
      <AuthHeading
        title="Forgot password"
        description="Enter the email you signed up with and we will send you a link to choose a new password."
      />

      {status === "success" ? (
        <StatusMessage tone="success">{GENERIC_SUCCESS}</StatusMessage>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <FormInput
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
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
              pendingLabel="Sending link…"
            >
              Send reset link
            </SubmitButton>
          </FieldGroup>
        </form>
      )}

      <p className="mt-8 text-sm">
        <TextLink to="/auth/sign-in">Back to sign in</TextLink>
      </p>
    </AuthLayout>
  );
}
