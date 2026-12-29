// Plain-language versions of sign-in and sign-up errors.
const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "That email or password isn't right.",
  "auth/wrong-password": "That email or password isn't right.",
  "auth/user-not-found": "That email or password isn't right.",
  "auth/invalid-email": "Please check the email address.",
  "auth/email-already-in-use": "That email already has an account. Sign in instead.",
  "auth/weak-password": "Use a password with at least 6 characters.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes and try again.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
};

export function authError(error: unknown, fallback: string): string {
  return MESSAGES[(error as { code?: string })?.code ?? ""] ?? fallback;
}
