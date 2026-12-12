import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Field, FieldGroup, FieldLabel } from "@repo/ui/components/field";
import { apiFetch, extractErrorMessage, setAuthToken } from "../api-client";
import { BRAND_NAME } from "../../brand";
import { AuthHeading, AuthLayout } from "../layout/AuthLayout";
import { FormInput } from "../../components/FormInput";
import { StatusMessage } from "../../components/StatusMessage";
import { SubmitButton } from "../../components/SubmitButton";
import { TextLink } from "../../components/TextLink";

const GENERIC_ERROR = "Unable to sign in. Please try again.";

type SubmitStatus = "idle" | "submitting";

function readToken(body: unknown): string | null {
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

export function SignInPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");

    setError(null);
    setStatus("submitting");

    try {
      const response = await apiFetch("/api/v1/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        setError(extractErrorMessage(body) ?? GENERIC_ERROR);
        setStatus("idle");
        return;
      }

      const token = readToken(await response.json().catch(() => null));
      if (token === null) {
        setError(GENERIC_ERROR);
        setStatus("idle");
        return;
      }

      setAuthToken(token);
      navigate("/app/home");
    } catch {
      setError(GENERIC_ERROR);
      setStatus("idle");
    }
  }

  return (
    <AuthLayout>
      <AuthHeading
        title="Sign in"
        description="Welcome back. Pick up where your experts left off."
      />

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
              required
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <FormInput
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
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
            pendingLabel="Signing in…"
          >
            Sign in
          </SubmitButton>
        </FieldGroup>
      </form>

      <div className="mt-8 flex flex-col gap-3 text-sm">
        <TextLink to="/auth/forgot-password" className="self-start">
          Forgot password?
        </TextLink>
        <p className="text-muted-foreground">
          New to {BRAND_NAME}?{" "}
          <TextLink to="/auth/sign-up">Create an account</TextLink>
        </p>
      </div>
    </AuthLayout>
  );
}
