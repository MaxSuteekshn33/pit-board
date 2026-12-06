import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchPendingEmails } from "@/lib/email";

// Called by Vercel Cron and/or Supabase pg_cron + pg_net with
// "Authorization: Bearer $CRON_SECRET". Runs the SLA jobs (idempotent, also
// scheduled in pg_cron) and then sends queued emails.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data: jobs, error } = await createAdminClient().rpc("run_sla_jobs");
  const emails = await dispatchPendingEmails(200);
  return NextResponse.json({ jobs, jobsError: error?.message ?? null, emails });
}

export const POST = GET;
