"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { allowedEmailDomains, appBaseUrl } from "@/lib/env";
import { DOMAIN_ERROR, isAllowedEmail, safeNext } from "@/lib/auth/domain";

export type OtpState = { error?: string; sentTo?: string; next?: string } | undefined;

/** Layer 2 of the domain lock: re-check on the server before Supabase sends anything. */
export async function sendOtp(_prev: OtpState, formData: FormData): Promise<OtpState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = safeNext(String(formData.get("next") ?? ""));
  if (!isAllowedEmail(email, allowedEmailDomains())) return { error: DOMAIN_ERROR };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${appBaseUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (/database error|saving new user/i.test(error.message)) return { error: DOMAIN_ERROR };
    if (/rate limit|security purposes/i.test(error.message))
      return { error: "Too many attempts. Please wait a minute and try again." };
    return { error: "We could not send the code. Please try again." };
  }
  return { sentTo: email, next };
}

export async function verifyOtp(_prev: OtpState, formData: FormData): Promise<OtpState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const token = String(formData.get("token") ?? "").replace(/\s/g, "");
  const next = safeNext(String(formData.get("next") ?? ""));
  if (!isAllowedEmail(email, allowedEmailDomains())) return { error: DOMAIN_ERROR };
  if (!/^\d{6}$/.test(token)) return { error: "Enter the 6-digit code from the email.", sentTo: email, next };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { error: "That code is wrong or has expired. Request a new one.", sentTo: email, next };
  redirect(next);
}
