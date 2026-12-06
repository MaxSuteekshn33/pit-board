import Link from "next/link";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Campus Fund" };

export default async function FundIndex() {
  const { supabase } = await requireViewer();
  const { data: rounds } = await supabase.from("fund_rounds").select("id, name, voting_opens_at, voting_closes_at").neq("status", "draft").order("voting_opens_at", { ascending: false });
  const now = Date.now();
  const current = rounds?.find((r) => new Date(r.voting_closes_at).getTime() > now);
  if (current) redirect(`/fund/${current.id}`);
  return (
    <div>
      <PageTitle title="Campus Fund">Students decide how Rs 1,00,000 a term is spent. No round is open right now.</PageTitle>
      <ul className="space-y-2">
        {(rounds ?? []).map((r) => (
          <li key={r.id}><Link className="underline" href={`/fund/${r.id}`}>{r.name}</Link> · closed {formatDate(r.voting_closes_at)}</li>
        ))}
      </ul>
    </div>
  );
}
