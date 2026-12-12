/**
 * Registration policy (ADR 0011). `ACCOUNT_CONFIRMATION_REQUIRED` absent or
 * "false" activates new accounts immediately; "true" restores the emailed
 * confirmation flow. Any other value is an operator error that stops startup.
 */
export const ACCOUNT_CONFIRMATION_REQUIRED = "ACCOUNT_CONFIRMATION_REQUIRED";

export class RegistrationPolicyError extends Error {
  constructor() {
    super(`${ACCOUNT_CONFIRMATION_REQUIRED} must be "true" or "false".`);
    this.name = "RegistrationPolicyError";
  }
}

export function parseConfirmationRequired(value: string | undefined): boolean {
  if (value === undefined || value === "false") {
    return false;
  }
  if (value === "true") {
    return true;
  }
  throw new RegistrationPolicyError();
}
