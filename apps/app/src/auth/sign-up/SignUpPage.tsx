import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@repo/ui/components/field";
import {
  DEFAULT_API_URL,
  extractErrorMessage,
  setAuthToken,
} from "../api-client";
import { AuthHeading, AuthLayout } from "../layout/AuthLayout";
import { FormInput } from "../../components/FormInput";
import { StatusMessage } from "../../components/StatusMessage";
import { SubmitButton } from "../../components/SubmitButton";
import { TextLink } from "../../components/TextLink";

const GENERIC_ERROR = "Unable to create account. Please try again.";

const CONFIRMATION_MESSAGE =
  "Account created. Check your email to confirm your account.";

type SubmitStatus = "idle" | "submitting" | "success";

/**
 * The API answers a successful registration with either a session (email
 * confirmation disabled, ADR 0011) or the original confirmation acknowledgement.
 */
type SignUpOutcome =
  | { kind: "session"; accessToken: string }
  | { kind: "confirmation-required" }
  | { kind: "unrecognized" };

function readOutcome(body: unknown): SignUpOutcome {
  if (typeof body !== "object" || body === null) {
    return { kind: "unrecognized" };
  }
  const accessToken = Reflect.get(body, "accessToken");
  if (
    typeof accessToken === "string" &&
    accessToken !== "" &&
    Reflect.get(body, "tokenType") === "Bearer"
  ) {
    return { kind: "session", accessToken };
  }
  if (Reflect.get(body, "message") === CONFIRMATION_MESSAGE) {
    return { kind: "confirmation-required" };
  }
  return { kind: "unrecognized" };
}

interface SignUpValues {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

function readValue(formData: FormData, key: keyof SignUpValues): string {
  return String(formData.get(key) ?? "");
}

export function SignUpPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const values: SignUpValues = {
      firstName: readValue(formData, "firstName"),
      lastName: readValue(formData, "lastName"),
      email: readValue(formData, "email"),
      password: readValue(formData, "password"),
      confirmPassword: readValue(formData, "confirmPassword"),
    };

    if (values.password !== values.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError(null);
    setStatus("submitting");

    const apiUrl = (import.meta.env.VITE_API_URL ?? DEFAULT_API_URL).replace(
      /\/$/,
      "",
    );

    try {
      const response = await fetch(`${apiUrl}/api/v1/auth/sign-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        setError(extractErrorMessage(body) ?? GENERIC_ERROR);
        setStatus("idle");
        return;
      }

      const outcome = readOutcome(await response.json().catch(() => null));

      if (outcome.kind === "session") {
        // Stays "submitting" until the guard takes over: no success flash.
        setAuthToken(outcome.accessToken);
        navigate("/app/home");
        return;
      }

      if (outcome.kind === "confirmation-required") {
        setStatus("success");
        return;
      }

      setError(GENERIC_ERROR);
      setStatus("idle");
    } catch {
      setError(GENERIC_ERROR);
      setStatus("idle");
    }
  }

  return (
    <AuthLayout>
      <AuthHeading
        title="Create your account"
        description="Set up your workspace and meet your experts."
      />

      {status === "success" ? (
        <StatusMessage tone="success">
          Check your email to confirm your account.
        </StatusMessage>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)}>
          <FieldGroup>
            <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
              <Field>
                <FieldLabel htmlFor="firstName">First name</FieldLabel>
                <FormInput
                  id="firstName"
                  name="firstName"
                  type="text"
                  autoComplete="given-name"
                  maxLength={100}
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="lastName">Last name</FieldLabel>
                <FormInput
                  id="lastName"
                  name="lastName"
                  type="text"
                  autoComplete="family-name"
                  maxLength={100}
                  required
                />
              </Field>
            </div>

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
                autoComplete="new-password"
                minLength={8}
                aria-describedby="password-hint"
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
              pendingLabel="Creating account…"
            >
              Create account
            </SubmitButton>
          </FieldGroup>
        </form>
      )}

      <p className="mt-8 text-sm text-muted-foreground">
        Already have an account? <TextLink to="/auth/sign-in">Sign in</TextLink>
      </p>
    </AuthLayout>
  );
}
