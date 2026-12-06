import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

// Storage and pg_cron migrations need Supabase services, so tests load the
// schema and logic migrations on top of a small Supabase stub.
const SQL = [
  read("tests/db/supabase-stub.sql"),
  read("supabase/migrations/0001_schema.sql"),
  read("supabase/migrations/0002_logic.sql"),
];

export type Row = Record<string, unknown>;

export class TestDb {
  constructor(public pg: PGlite) {}

  static async create() {
    const pg = new PGlite();
    for (const sql of SQL) await pg.exec(sql);
    return new TestDb(pg);
  }

  /** Run as the database owner with no signed-in user (cron, service role, seed). */
  async system<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    await this.pg.exec("reset role; select set_config('request.jwt.claims', '', false);");
    return (await this.pg.query<T>(sql, params)).rows;
  }

  /** Run as a signed-in user through the `authenticated` role, so RLS applies. */
  async as<T = Row>(userId: string, sql: string, params: unknown[] = []): Promise<T[]> {
    await this.pg.exec("reset role");
    await this.pg.query("select set_config('request.jwt.claims', $1, false)", [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await this.pg.exec("set role authenticated");
    try {
      return (await this.pg.query<T>(sql, params)).rows;
    } finally {
      await this.pg.exec("reset role");
    }
  }

  async anon<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    await this.pg.exec("reset role; select set_config('request.jwt.claims', '', false); set role anon;");
    try {
      return (await this.pg.query<T>(sql, params)).rows;
    } finally {
      await this.pg.exec("reset role");
    }
  }

  async createUser(email: string, role = "student", fullName = email.split("@")[0]) {
    const [u] = await this.system<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [email, JSON.stringify({ full_name: fullName })],
    );
    await this.system("update public.profiles set role = $2 where id = $1", [u.id, role]);
    return u.id;
  }

  async createCategory(name: string, ownerId: string | null, counterpartId: string | null = null) {
    const [c] = await this.system<{ id: string }>(
      "insert into public.categories (name, owner_id, admin_counterpart_id) values ($1, $2, $3) returning id",
      [name, ownerId, counterpartId],
    );
    return c.id;
  }

  async raiseIssue(
    reporterId: string,
    categoryId: string,
    opts: { severity?: string; anonymous?: boolean; title?: string } = {},
  ) {
    const [i] = await this.as<{ id: string; ref: string }>(
      reporterId,
      `insert into public.issues (title, description, category_id, severity, reporter_id, is_anonymous)
       values ($1, 'details', $2, $3, $4, $5) returning id, ref`,
      [opts.title ?? "No water on 4th floor", categoryId, opts.severity ?? "routine", reporterId, opts.anonymous ?? false],
    );
    return i;
  }

  async issue(id: string) {
    const [row] = await this.system<Row>("select * from public.issues where id = $1", [id]);
    return row;
  }
}

export async function expectError(p: Promise<unknown>, match?: RegExp) {
  try {
    await p;
  } catch (e) {
    if (match && !match.test(String((e as Error).message))) {
      throw new Error(`Expected error matching ${match}, got: ${(e as Error).message}`);
    }
    return (e as Error).message;
  }
  throw new Error("Expected an error, but the statement succeeded");
}
