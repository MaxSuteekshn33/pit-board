import Link from "next/link";
import { allowedEmailDomains } from "@/lib/env";
import { DOMAIN_ERROR, safeNext } from "@/lib/auth/domain";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  domain: DOMAIN_ERROR,
  link: "That sign-in link is invalid or has expired. Request a new code.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
    <div className="mx-auto max-w-sm py-6">
      <p className="text-sm font-semibold uppercase tracking-wide text-accent-dark">IMF · IIFT Kolkata</p>
      <h1 className="mt-1 text-3xl font-bold">Pit Board</h1>
      <p className="mt-2 text-lg">You raise it. We fix it. Everyone sees it.</p>
      <p className="mt-4 text-neutral-700">
        Every issue gets a named owner, a deadline and an escalation path. It closes only when you confirm the fix.
      </p>
      {next.startsWith("/r/") && (
        <p className="mt-4 rounded-md border border-accent bg-accent/10 px-3 py-2 font-medium">
          Sign in once and we will take you straight back to the quick report form.
        </p>
      )}
      <div className="mt-6">
        <LoginForm next={next} allowedDomains={allowedEmailDomains()} initialError={sp.error ? ERRORS[sp.error] ?? ERRORS.link : undefined} />
      </div>
      <p className="mt-8 text-sm text-neutral-700">
        Only <strong>@{allowedEmailDomains().join(", @")}</strong> accounts can sign in.{" "}
        <Link href="/scoreboard" className="underline">See the public scoreboard</Link> without signing in.
      </p>
    </div>
  );
}
