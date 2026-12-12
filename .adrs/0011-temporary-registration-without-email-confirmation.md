# ADR 0011 — Temporary registration without email confirmation

- **Status:** accepted
- **Date:** 2026-12-12
- **Spec:** [cadastro-sem-confirmacao-email](../specs/cadastro-sem-confirmacao-email.md)
- **Amends:** ADR 0002 (sign-up conventions) and ADR 0004 (confirm account) while the flag is off. Both remain valid when it is on.

## Context

Email delivery is not reliable enough yet to put in front of every new user. Account confirmation (ADR 0004) blocks a new user until the emailed link is opened, so a delivery problem means the user can never get in. The product needs registration to work without email for now, without deleting the confirmation flow it will return to.

## Decisions

1. **One API-only flag.** `ACCOUNT_CONFIRMATION_REQUIRED` is read by `SignUpUseCase` through `parseConfirmationRequired()` (`apps/api/src/auth/application/registration-policy.ts`).
   - Absent or `"false"`: confirmation is skipped (the temporary default).
   - `"true"`: the original confirmation flow runs.
   - Any other value throws `RegistrationPolicyError` when the use case is built, so the API fails at startup. The error message never echoes the value.
2. **Immediate activation in one transaction.** With confirmation off, a single `UnitOfWork.run` does three things: creates the account, calls `activateIfPending` (status `active`, `session_version` 0 → 1), and signs the JWT with `AccessTokenService`. If any step fails, the transaction rolls back and no account is left behind.
   - No confirmation token row is written and no email is sent, including no "A new session was created" email.
   - `SignInUseCase` is not reused, because it sends that email.
3. **Response contract.**
   - With confirmation off, `201` returns the existing session shape: `{ accessToken, tokenType: "Bearer", expiresIn: 86400 }`.
   - With confirmation on, `201` keeps the exact acknowledgement: `{ message: "Account created. Check your email to confirm your account." }`.
   - `409` and `502` mapping is unchanged.
4. **The client follows the response, not a flag.**
   - On a session body, `SignUpPage` stores `auth_token` and navigates to `/app/home`, where the guard validates it.
   - On the exact acknowledgement, it shows "Check your email to confirm your account."
   - On anything else, including a failure to write to storage, it shows the generic error.
5. **Existing pending accounts are untouched.** They stay `pending`, and their confirmation links still work.
6. **Load tests pin the original flow.** The isolated load-test API always gets `ACCOUNT_CONFIRMATION_REQUIRED=true` (`load-tests/api-environment.mjs`), because its journey consumes confirmation links.
7. **Turbo.** The variable is in `test.env` (hashed) and `dev.passThroughEnv` (not hashed), so strict env filtering stays on.

## Alternatives considered

- **Delete the confirmation flow:** rejected, because it is coming back once email is reliable.
- **A client build flag (`VITE_*`):** rejected. It could drift from the API, and the response shape already tells the client what happened.
- **Reuse `SignInUseCase` after creating the account:** rejected, because it sends a session email and would make registration depend on email again.
- **Activate older pending accounts in a migration:** rejected. The users never asked for it, and it is not reversible.

## Consequences and rollback

- Email is still required for sign-in (session notification), forgot-password and reset-password. A provider outage still blocks those flows.
- Accounts created while the flag is off never had their email verified. Re-enabling confirmation does not retroactively verify them.
- Restore: set `ACCOUNT_CONFIRMATION_REQUIRED=true` and restart the API. No code, schema or data change is needed.
- Remove the temporary mode later by deleting the flag, `registerActive` and the client's session branch.
