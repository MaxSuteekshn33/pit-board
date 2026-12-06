"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { DOMAIN_ERROR, isAllowedEmail } from "@/lib/auth/domain";
import { sendOtp, verifyOtp, type OtpState } from "./actions";

export function LoginForm({ next, allowedDomains, initialError }: { next: string; allowedDomains: string[]; initialError?: string }) {
  const [sendState, sendAction, sending] = useActionState<OtpState, FormData>(sendOtp, undefined);
  const [verifyState, verifyAction, verifying] = useActionState<OtpState, FormData>(verifyOtp, undefined);
  const [clientError, setClientError] = useState<string | undefined>(initialError);
  const [googleBusy, setGoogleBusy] = useState(false);

  const sentTo = verifyState?.sentTo ?? sendState?.sentTo;
  const error = clientError ?? (sentTo ? verifyState?.error : sendState?.error);

  // Layer 1 of the domain lock: reject other domains before anything is sent.
  function checkDomain(e: React.FormEvent<HTMLFormElement>) {
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    if (!isAllowedEmail(email, allowedDomains)) {
      e.preventDefault();
      setClientError(DOMAIN_ERROR);
    } else {
      setClientError(undefined);
    }
  }

  async function google() {
    setGoogleBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        // Hint Google to show only college accounts; the database still enforces it.
        queryParams: { hd: allowedDomains[0] ?? "", prompt: "select_account" },
      },
    });
    if (error) {
      setGoogleBusy(false);
      setClientError("Google sign-in is not available right now. Use your email instead.");
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 font-medium text-red-800">
          {error}
        </p>
      )}

      {!sentTo ? (
        <form action={sendAction} onSubmit={checkDomain} className="space-y-3" noValidate>
          <input type="hidden" name="next" value={next} />
          <div className="space-y-1">
            <Label htmlFor="email">College email</Label>
            <Input id="email" name="email" type="email" inputMode="email" autoComplete="email"
              placeholder={`yourname@${allowedDomains[0] ?? "iift.edu"}`} required autoFocus />
          </div>
          <Button type="submit" className="w-full" disabled={sending}>
            {sending ? "Sending…" : "Email me a sign-in code"}
          </Button>
        </form>
      ) : (
        <form action={verifyAction} className="space-y-3">
          <p role="status">
            We sent a 6-digit code and a sign-in link to <strong>{sentTo}</strong>. Enter the code, or tap the link in the email.
          </p>
          <input type="hidden" name="email" value={sentTo} />
          <input type="hidden" name="next" value={next} />
          <div className="space-y-1">
            <Label htmlFor="token">6-digit code</Label>
            <Input id="token" name="token" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
              maxLength={6} className="text-center font-mono text-2xl tracking-[0.5em]" required autoFocus />
          </div>
          <Button type="submit" className="w-full" disabled={verifying}>
            {verifying ? "Checking…" : "Sign in"}
          </Button>
          <button type="button" onClick={() => window.location.reload()} className="w-full py-2 text-sm underline">
            Use a different email
          </button>
        </form>
      )}

      <div className="flex items-center gap-3 text-sm text-neutral-600">
        <span className="h-px flex-1 bg-neutral-200" /> or <span className="h-px flex-1 bg-neutral-200" />
      </div>

      <Button type="button" variant="outline" className="w-full" onClick={google} disabled={googleBusy}>
        <svg viewBox="0 0 24 24" aria-hidden className="size-5">
          <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
          <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
          <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8z" />
          <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
        </svg>
        Continue with Google
      </Button>
    </div>
  );
}
