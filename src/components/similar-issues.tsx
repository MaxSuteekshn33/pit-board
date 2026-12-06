"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { supportIssue } from "@/app/issues/actions";
import { STATUS_LABEL } from "@/lib/format";
import type { IssueStatus } from "@/lib/types";

type Similar = { id: string; ref: string; title: string; status: IssueStatus; location_name: string | null; support_count: number };

/** Duplicate check: similar open issues at the same location (or category) while typing. */
export function SimilarIssues({ title, locationId, categoryId }: { title: string; locationId?: string; categoryId?: string }) {
  const [items, setItems] = useState<Similar[]>([]);
  const [done, setDone] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    if (title.trim().length < 4 || (!locationId && !categoryId)) {
      setItems([]);
      return;
    }
    const t = setTimeout(async () => {
      const { data } = await createClient().rpc("similar_open_issues", {
        p_title: title,
        p_location_id: locationId || null,
        p_category_id: locationId ? null : categoryId || null,
      });
      setItems((data as Similar[]) ?? []);
    }, 400);
    return () => clearTimeout(t);
  }, [title, locationId, categoryId]);

  if (!items.length) return null;
  return (
    <section aria-live="polite" className="rounded-md border border-amber-300 bg-amber-50 p-3">
      <h3 className="font-semibold">Already reported? Add a +1 instead of a new issue.</h3>
      <ul className="mt-2 space-y-2">
        {items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white p-2">
            <span>
              <Link href={`/issues/${s.ref}`} className="font-medium underline">{s.ref}: {s.title}</Link>
              <span className="block text-sm text-neutral-700">
                {STATUS_LABEL[s.status]}{s.location_name ? ` · ${s.location_name}` : ""} · {s.support_count} +1s
              </span>
            </span>
            {done[s.id] ? (
              <span role="status" className="text-sm font-semibold text-green-800">{done[s.id]}</span>
            ) : (
              <button type="button" disabled={pending}
                onClick={() => start(async () => {
                  const r = await supportIssue(s.id);
                  setDone((d) => ({ ...d, [s.id]: r?.error ?? "+1 added" }));
                })}
                className="min-h-11 rounded-md border border-black px-3 font-semibold hover:bg-neutral-100">
                +1 this
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
