import { requireViewer } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { Notification } from "@/lib/types";
import { markAllRead } from "./actions";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const { supabase } = await requireViewer();
  const { data } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(100);
  const items = (data ?? []) as Notification[];
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Notifications">{unread ? `${unread} unread` : "All caught up."}</PageTitle>
      {unread > 0 && (
        <form action={markAllRead} className="mb-4"><Button variant="outline" size="sm">Mark all as read</Button></form>
      )}
      <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
        {items.map((n) => (
          <li key={n.id}>
            <a href={`/notifications/${n.id}`} className={`block p-4 hover:bg-neutral-50 ${n.read_at ? "" : "border-l-4 border-accent"}`}>
              <span className="block font-semibold">{!n.read_at && <span className="sr-only">Unread: </span>}{n.title}</span>
              {n.body && <span className="block text-neutral-700">{n.body}</span>}
              <span className="block text-sm text-neutral-600">{formatDateTime(n.created_at)}</span>
            </a>
          </li>
        ))}
        {!items.length && <li className="p-4 text-neutral-700">Nothing yet.</li>}
      </ul>
    </div>
  );
}
