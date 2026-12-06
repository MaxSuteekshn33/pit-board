import Link from "next/link";
import { Lightbulb, PlusCircle, QrCode, Trophy } from "lucide-react";
import { requireViewer, isStaff } from "@/lib/session";
import { IssueCard } from "@/components/issue-card";
import type { PublicIssue } from "@/lib/types";

export default async function Home({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { supabase, profile } = await requireViewer();
  const { denied } = await searchParams;
  const { data } = await supabase
    .from("public_issues")
    .select("*")
    .eq("is_mine", true)
    .in("status", ["open", "in_progress", "reopened", "resolved_pending_confirmation"])
    .order("due_at")
    .limit(5);
  const mine = (data ?? []) as PublicIssue[];
  const waiting = mine.filter((i) => i.status === "resolved_pending_confirmation");

  return (
    <div className="space-y-8">
      {denied && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-red-800">You do not have access to that page.</p>}
      <section>
        <p className="text-sm font-semibold uppercase tracking-wide text-accent-dark">Hi {profile.full_name?.split(" ")[0] ?? "there"}</p>
        <h1 className="mt-1 text-3xl font-bold leading-tight">You raise it. We fix it.<br />Everyone sees it.</h1>
      </section>

      {waiting.length > 0 && (
        <section className="rounded-lg border-2 border-amber-400 bg-amber-50 p-4">
          <h2 className="font-semibold">{waiting.length === 1 ? "1 fix is" : `${waiting.length} fixes are`} waiting for your confirmation</h2>
          <ul className="mt-2 space-y-1">
            {waiting.map((i) => (
              <li key={i.id}><Link className="font-medium underline" href={`/issues/${i.ref}?confirm=1`}>{i.ref}: {i.title}</Link></li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2">
        <Link href="/issues/new" className="flex min-h-20 items-center gap-3 rounded-lg bg-accent p-4 text-lg font-bold text-black">
          <PlusCircle className="size-7" aria-hidden /> Raise an issue
        </Link>
        <Link href="/ideas" className="flex min-h-20 items-center gap-3 rounded-lg border border-neutral-300 p-4 text-lg font-semibold">
          <Lightbulb className="size-7" aria-hidden /> Ideas lane
        </Link>
        <Link href="/fund" className="flex min-h-20 items-center gap-3 rounded-lg border border-neutral-300 p-4 text-lg font-semibold">
          <Trophy className="size-7" aria-hidden /> Campus Fund
        </Link>
        <Link href="/scoreboard" className="flex min-h-20 items-center gap-3 rounded-lg border border-neutral-300 p-4 text-lg font-semibold">
          <QrCode className="size-7" aria-hidden /> Public scoreboard
        </Link>
      </nav>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">My open issues</h2>
          <Link href="/my" className="text-sm underline">See all</Link>
        </div>
        {mine.length ? (
          <ul className="space-y-3">{mine.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>
        ) : (
          <p className="text-neutral-700">Nothing open. Spot something broken? Scan the QR code on the wall or raise it here.</p>
        )}
      </section>

      {isStaff(profile.role) && (
        <p><Link href="/owner" className="font-semibold underline">Go to your queue →</Link></p>
      )}
    </div>
  );
}
