export function messageMatches(message, recipient, subject) {
  return (
    message.Subject === subject &&
    Array.isArray(message.To) &&
    message.To.some(
      (to) => to.Address?.toLowerCase() === recipient.toLowerCase(),
    )
  );
}
export function extractToken(message, recipient, type) {
  const subject =
    type === "confirmation" ? "Confirm your account" : "Reset your password";
  const path = type === "confirmation" ? "confirm-account" : "reset-password";
  if (!messageMatches(message, recipient, subject))
    throw new Error("Mailbox ownership/type mismatch");
  const match = String(message.Text ?? "").match(
    new RegExp(`/auth/${path}\\?token=([A-Za-z0-9_-]+)`),
  );
  if (!match) throw new Error("Expected token path was not found");
  return match[1];
}
