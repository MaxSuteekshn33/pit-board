// Shared by the sign-in form (layer 1) and the server action (layer 2).
// The database trigger on auth.users is layer 3.
export const DOMAIN_ERROR = "Please use your IIFT email address.";

export function emailDomain(email: string): string | null {
  const m = /^[^@\s]+@([^@\s]+)$/.exec(email.trim());
  return m ? m[1].toLowerCase() : null;
}

export function isAllowedEmail(email: string, allowedDomains: string[]): boolean {
  const domain = emailDomain(email);
  if (!domain) return false;
  return allowedDomains.map((d) => d.trim().toLowerCase()).includes(domain);
}

/** Only allow redirects back into this app (QR codes rely on `next`). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (next.startsWith("/login") || next.startsWith("/auth/")) return fallback;
  return next;
}
