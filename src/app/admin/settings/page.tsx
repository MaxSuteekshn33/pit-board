import { requireRole, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { ActionForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveSettings } from "../actions";

export const metadata = { title: "Settings" };

const FIELDS: [string, string, string][] = [
  ["ideas_threshold", "Votes for an idea to reach council review", "Default 22 = 10% of 215 students."],
  ["idea_decision_days", "Days the council has to decide an idea", ""],
  ["auto_close_hours", "Hours before a fix auto-closes without a reply", ""],
  ["min_group_size_for_stats", "Minimum responses before showing a location average", "Protects anonymity on the scoreboard."],
  ["daily_issue_limit", "New issues per student per 24 hours", ""],
];

export default async function SettingsPage() {
  const { supabase } = await requireRole(isGensec);
  const { data } = await supabase.from("settings").select("key, value");
  const v = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return (
    <div className="max-w-xl">
      <PageTitle title="Settings" />
      <ActionForm action={saveSettings} className="space-y-4">
        {FIELDS.map(([key, label, help]) => (
          <label key={key} className="block text-sm font-semibold">{label}
            <Input name={key} type="number" min={1} defaultValue={v[key]} required />
            {help && <span className="font-normal text-neutral-600">{help}</span>}
          </label>
        ))}
        <label className="block text-sm font-semibold">Allowed email domains (database check)
          <Input name="allowed_email_domains" defaultValue={v.allowed_email_domains} required />
          <span className="font-normal text-neutral-600">Keep this the same as the ALLOWED_EMAIL_DOMAINS environment variable.</span>
        </label>
        <Button variant="dark">Save settings</Button>
      </ActionForm>
    </div>
  );
}
