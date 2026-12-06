# Pit Board

**You raise it. We fix it. Everyone sees it.**

Pit Board is the IMF (student council) service standard for IIFT Kolkata. It is not a complaint box. Every issue gets a named owner, a deadline and an escalation path, and it closes only when the student who raised it confirms the fix. A public scoreboard shows how the council is doing.

Built with Next.js 15 (App Router, TypeScript), Tailwind CSS 4, shadcn/ui-style components, and Supabase (Postgres, Auth, Storage, Row Level Security, pg_cron).

**Live:** https://pit-board-nine.vercel.app · Public scoreboard (no sign-in): https://pit-board-nine.vercel.app/scoreboard

Sign-in is limited to `@iift.edu` email addresses. The screenshots below show the seeded demo data.

## Screenshots

**Public scoreboard.** Aggregates only, no names. Anyone can open it.

![Public scoreboard](docs/screenshots/scoreboard.png)

| Sign in with a college email | Raise an issue (phone) |
|---|---|
| ![Sign-in page](docs/screenshots/login.png) | ![Raise an issue form on a phone](docs/screenshots/raise-issue-mobile.png) |

| Student home | All issues |
|---|---|
| ![Student home](docs/screenshots/home.png) | ![All issues list](docs/screenshots/issues.png) |

**An issue's full history.** Every issue has an owner, a deadline and a timeline. It closes only when the student confirms the fix.

| Closed after a reopen | Escalated when overdue |
|---|---|
| ![Closed issue with timeline](docs/screenshots/issue-detail.png) | ![Escalated issue](docs/screenshots/issue-escalated.png) |

**Owner queue.** Sorted by time left, overdue items first.

![Owner queue](docs/screenshots/owner-queue.png)

| Ideas lane | Campus Fund ballot |
|---|---|
| ![Ideas lane](docs/screenshots/ideas.png) | ![Campus Fund round](docs/screenshots/fund-round.png) |

**Admin dashboard (GenSec).** Every issue with filters, the escalation list to forward, and the monthly report with CSV export and copy-as-text.

| All issues and escalation list | Monthly report |
|---|---|
| ![Admin issues dashboard](docs/screenshots/admin-issues.png) | ![Admin monthly report](docs/screenshots/admin-report.png) |

---

## Contents

1. [Local setup](#1-local-setup)
2. [Supabase project setup](#2-supabase-project-setup)
3. [Environment variables](#3-environment-variables)
4. [Seed data](#4-seed-data)
5. [Deploy to Vercel](#5-deploy-to-vercel)
6. [Scheduled jobs and email](#6-scheduled-jobs-and-email)
7. [Printing QR codes](#7-printing-qr-codes)
8. [Tests](#8-tests)
9. [How it works](#9-how-it-works)

---

## 1. Local setup

Needs Node 20.6 or later.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Fill in `.env.local` (see [section 3](#3-environment-variables)), set up Supabase ([section 2](#2-supabase-project-setup)), then:

```bash
npm run dev
```

Open http://localhost:3000. Without a `RESEND_API_KEY`, notification emails are printed to the terminal instead of being sent. Sign-in emails are sent by Supabase itself.

## 2. Supabase project setup

1. **Create a project** at https://supabase.com (choose the Mumbai region). From *Project settings → API*, copy the URL, the `anon` key and the `service_role` key into `.env.local`.

2. **Run the migrations**, in order, in *SQL Editor* (paste each file and run it):
   - `supabase/migrations/0001_schema.sql` tables, roles, Row Level Security
   - `supabase/migrations/0002_logic.sql` lifecycle triggers, escalation, ideas, Campus Fund, scoreboard
   - `supabase/migrations/0003_storage.sql` private `issue-photos` bucket (5 MB, images only)
   - `supabase/migrations/0004_cron.sql` runs escalation every 15 minutes. First enable **pg_cron** in *Database → Extensions*.

   Or, with the Supabase CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.

3. **Email sign-in (magic link and 6-digit OTP).** In *Authentication → Sign In / Providers → Email*: enable Email, keep "Confirm email" on, and set the email OTP length to **6**.

   In *Authentication → Emails → Templates*, edit both **Magic Link** and **Confirm signup** so the email carries the code and a link that works on any device:

   ```html
   <h2>Your Pit Board sign-in code</h2>
   <p style="font-size:28px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
   <p>Or tap: <a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Sign in to Pit Board</a></p>
   ```

   `{{ .RedirectTo }}` is `APP_BASE_URL/auth/callback?next=…`, so students who scanned a QR code land back on the quick form.

4. **Custom SMTP (needed for real use).** Supabase's built-in mailer only sends a handful of emails per hour. In *Project settings → Authentication → SMTP*, add an SMTP provider (Resend works: host `smtp.resend.com`, user `resend`, password = your Resend API key) and raise the email rate limit under *Authentication → Rate Limits*.

5. **Redirect URLs.** In *Authentication → URL Configuration*: set **Site URL** to your `APP_BASE_URL`, and add these to **Redirect URLs**:
   - `http://localhost:3000/auth/callback`
   - `https://<your-app>.vercel.app/auth/callback` (and any custom domain)

6. **Google sign-in.** In Google Cloud Console, create an OAuth client ID (type *Web application*) with the authorised redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. In Supabase *Authentication → Sign In / Providers → Google*, enable it and paste the client ID and secret. If the institute uses Google Workspace, you can also make the OAuth consent screen *Internal*. Either way, the database trigger blocks other domains.

7. **Sessions for 30 days.** The app keeps its session cookies for 30 days and refreshes tokens automatically. To make Supabase enforce the same limit server-side, on a paid plan set *Authentication → Sessions → Time-box user sessions* to 30 days.

8. **Allowed domains in the database.** The trigger reads the `allowed_email_domains` setting (default `iift.edu`). If you change `ALLOWED_EMAIL_DOMAINS`, change it in *Admin → Settings* as well.

## 3. Environment variables

| Name | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Public anon key (RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Email dispatch, cron route and seed script. Never expose it. |
| `ALLOWED_EMAIL_DOMAINS` | server | Comma-separated, case-insensitive, e.g. `iift.edu`. Exact match: add `kol.iift.edu` separately if needed. |
| `APP_BASE_URL` | server | Public URL without trailing slash. Used in QR codes and email links. |
| `SEED_ADMIN_EMAIL` | seed script | This account becomes the first superadmin. |
| `RESEND_API_KEY` | server, optional | Sends notification emails. Without it they are logged. |
| `EMAIL_FROM` | server, optional | From address on a domain verified in Resend. |
| `CRON_SECRET` | server | Bearer token that protects `/api/cron/dispatch`. |

## 4. Seed data

```bash
npm run seed
```

This creates the 10 categories, 21 locations (C wing 3–7, W wing 4–6, Girls' hostel 2–6 washrooms, mess counters 1–3, common rooms, gym, badminton court), the superadmin from `SEED_ADMIN_EMAIL`, and demo data: 3 demo council/staff accounts, 12 demo students, 15 sample issues across every status, 5 ideas, and a Campus Fund round with 5 approved proposals.

Demo accounts use addresses like `pitboard.demo.student1@iift.edu`. They exist only so the samples have reporters and owners; the seed marks their notifications as already emailed so nothing is sent to them. For production, seed without sample data:

```bash
npm run seed:prod
```

After seeding, sign in with `SEED_ADMIN_EMAIL`, then go to **Admin → Users & roles** to make council members `owner` and staff `admin_counterpart`, and to **Admin → Categories & owners** to assign each category's owner. Until then, new issues go to the superadmin.

## 5. Deploy to Vercel

1. Push this folder to a GitHub repository and import it at https://vercel.com/new.
2. Add every variable from [section 3](#3-environment-variables) under *Settings → Environment Variables*. Set `APP_BASE_URL` to the production URL.
3. Deploy. Then add `https://<your-app>.vercel.app/auth/callback` to Supabase's Redirect URLs and set Supabase's Site URL to the same domain.
4. `vercel.json` registers a daily Vercel Cron call to `/api/cron/dispatch` (Vercel sends `CRON_SECRET` automatically). For faster email delivery see the next section.

## 6. Scheduled jobs and email

- **Escalation, auto-close and interim-reply flags** run in the database every 15 minutes via pg_cron (`0004_cron.sql` calls `public.run_sla_jobs()`).
- **Emails** are written to the `notifications` table (which also drives the in-app bell) and sent by the app:
  - straight after any action in the app (new issue, resolve, decline, idea decision, fund announcements);
  - by `/api/cron/dispatch`, for emails created by the database job (overdue and escalation alerts, interim reply overdue). This route also runs `run_sla_jobs()`, so it works even without pg_cron.

  To call it every 5 minutes from Supabase, enable **pg_net** and run once in the SQL editor:

  ```sql
  select cron.schedule('pit-board-email-dispatch', '*/5 * * * *', $$
    select net.http_post(
      url := 'https://YOUR-APP.vercel.app/api/cron/dispatch',
      headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET')
    )
  $$);
  ```

The "Was this fixed?" email has **Yes, fixed** and **No, still a problem** buttons. They open the issue with that choice highlighted, and the student taps once more to confirm. This stops email link scanners from closing issues by accident.

## 7. Printing QR codes

1. Sign in as GenSec and open **Admin → Locations & QR**.
2. **Download QR (PNG)** gives a 1024 px PNG for one location.
3. **Printable A4 sheet** prints every active location, 6 per A4 page, each labelled with the location name and "Scan to report a problem here". To print only some, tick them and press **Print selected**.
4. In the print dialog choose A4, scale 100%, margins *Default*. Laminate and stick them at eye level by the door.

Each code opens `APP_BASE_URL/r/<CODE>` (for example `/r/CW-4-WR`). If the student is not signed in, they sign in once and come straight back to the 10-second form. A 4–5 star rating with nothing ticked is saved as a rating only (one per student per place per day). Anything ticked creates an issue with the location already filled in.

Set `APP_BASE_URL` to the final domain **before** printing: the URL is baked into the code.

## 8. Tests

```bash
npm test
```

68 tests, no Docker or Supabase needed. The database tests load the real migrations into [PGlite](https://pglite.dev) (Postgres in WebAssembly) on top of a small Supabase stub (`tests/db/supabase-stub.sql`), and run queries as different users through the `authenticated` role so RLS applies.

| Requirement | Test |
|---|---|
| Non-IIFT email rejected at the form, the server and the database trigger | `tests/unit/domain-lock.test.ts`, `tests/db/database.test.ts` › email domain lock |
| A student cannot read the reporter of an anonymous issue | › anonymous issues |
| A student cannot change another student's issue status | › issue permissions |
| `due_at` is correct for each severity | › deadlines |
| Escalation levels trigger at the right times | › escalation |
| Auto-close after 48 hours without a reply | › auto-close |
| Idea moves to under_review exactly at the threshold | › ideas |
| One vote per user per idea; one ballot per user per round | › ideas, › Campus Fund |
| Campus Fund allocation skips proposals that no longer fit | › Campus Fund |

Also: `npm run typecheck`, `npm run lint`, `npm run build`.

## 9. How it works

### Access and roles

- Only `/scoreboard` and `/login` are public. Everything else redirects to `/login?next=<url>` and returns there after sign-in.
- The domain lock is enforced three times: in the sign-in form, in the `sendOtp` server action, and by a `BEFORE INSERT OR UPDATE OF email` trigger on `auth.users`, which also blocks Google accounts from other domains.
- Roles live in `profiles.role` and change only through `set_user_role()`: GenSec and superadmin can change roles, only a superadmin can grant or remove superadmin, and the last superadmin cannot be demoted.

| Role | Can |
|---|---|
| student | raise issues, +1, upvote ideas, confirm or reopen own issues, vote in the Campus Fund |
| owner | everything a student can, plus work issues in their categories (start, comment, resolve, decline), decide ideas, cost fund proposals |
| admin_counterpart | read and comment on their category's issues, mark them in progress |
| gensec | everything: all issues, reassignment, settings, reports, roles, fund rounds |
| superadmin | gensec plus granting superadmin |

### Anonymous issues

Students read issues through the `public_issues` view, which returns `reporter_id = null` and "Anonymous student" for anonymous issues unless the viewer is the reporter, an owner or the GenSec. The base `issues` table only returns rows to the reporter, owners and GenSec. The timeline view (`public_issue_events`) hides the reporter in the same way. Admin counterparts do not see anonymous reporters.

### Issue lifecycle

`open → in_progress → resolved_pending_confirmation → closed`, with `reopened` and `declined`. A trigger (`issues_guard`) decides who may make each move, sets the timestamps and writes the timeline event, so the rules hold even if someone calls the API directly.

| Severity | Deadline |
|---|---|
| urgent (water, power, safety) | 24 hours |
| routine (maintenance) | 72 hours |
| policy (needs an admin decision) | 14 days, interim reply due in 5 days |

Escalation (every 15 minutes): level 1 *Overdue* when the deadline passes (GenSec notified); level 2 *Escalated to Assistant Registrar* at deadline + 24 h (urgent) or + 72 h (others), listed on the GenSec's escalation list to forward; level 3 *Escalated to Head of Campus* 48 h after that. Fixes not answered within 48 h are auto-closed. Reopening resets the deadline to now + the original SLA.

### Scoreboard definitions

- **Closed within deadline**: of issues closed this month, the share whose fix (`resolved_at`) came before `due_at`.
- **Median hours to fix**: from raising to the owner marking it fixed, for issues closed this month. The student's confirmation delay is not counted against the owner.
- **Reopen rate**: of issues closed this month, the share reopened at least once.
- Location averages are hidden below `min_group_size_for_stats` responses (default 30).

### Campus Fund

With N proposals on the ballot, rank 1 gets N points, rank 2 gets N − 1, and so on. After voting closes, proposals are funded in order of points (ties: cheaper first), skipping any that no longer fit the money left. Ballots are only readable by their owner; results come from the `fund_results()` security-definer function. The ballot is locked once voting opens.

### Project layout

```
supabase/migrations/   schema, logic, storage, cron
scripts/seed.mjs       seed script
src/middleware.ts      session refresh, login redirect, first-login profile check
src/app/               pages and server actions (issues, r/[code], ideas, fund, scoreboard, admin, …)
src/components/        UI (components/ui holds the shadcn-style primitives)
src/lib/               Supabase clients, domain check, formatting, email outbox, report export
tests/                 unit tests and PGlite database tests
```
