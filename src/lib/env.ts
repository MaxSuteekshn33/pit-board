/** Comma-separated, case-insensitive list of allowed sign-in domains. */
export function allowedEmailDomains(): string[] {
  return (process.env.ALLOWED_EMAIL_DOMAINS ?? "iift.edu")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

export function appBaseUrl(): string {
  return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const supabaseAnonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Sessions persist for 30 days. */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
