import Link from "next/link";
import { Bell, LogOut, Menu } from "lucide-react";
import { getViewer, isCouncil, isGensec, isStaff } from "@/lib/session";

export async function Header() {
  const { supabase, user, profile } = await getViewer();

  let unread = 0;
  if (user) {
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    unread = count ?? 0;
  }

  const links: { href: string; label: string }[] = user
    ? [
        { href: "/issues/new", label: "Raise an issue" },
        { href: "/my", label: "My stuff" },
        { href: "/issues", label: "All issues" },
        { href: "/ideas", label: "Ideas" },
        { href: "/fund", label: "Campus Fund" },
        { href: "/scoreboard", label: "Scoreboard" },
        ...(isStaff(profile?.role) ? [{ href: "/owner", label: isCouncil(profile?.role) ? "My queue" : "Staff queue" }] : []),
        ...(isGensec(profile?.role) ? [{ href: "/admin", label: "Admin" }] : []),
      ]
    : [{ href: "/scoreboard", label: "Scoreboard" }];

  return (
    <header className="no-print sticky top-0 z-20 border-b border-neutral-200 bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:bg-white focus:p-2">
        Skip to content
      </a>
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2">
        <Link href={user ? "/" : "/scoreboard"} className="mr-auto flex items-center gap-2 py-2 text-lg font-bold">
          <span aria-hidden className="inline-block size-3 rounded-sm bg-accent" />
          Pit Board
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-sm font-medium hover:bg-neutral-100">
              {l.label}
            </Link>
          ))}
        </nav>

        {user ? (
          <>
            <Link
              href="/notifications"
              className="relative inline-flex size-11 items-center justify-center rounded-md hover:bg-neutral-100"
              aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            >
              <Bell className="size-5" aria-hidden />
              {unread > 0 && (
                <span className="absolute right-1 top-1 min-w-5 rounded-full bg-accent px-1 text-center text-xs font-bold text-black">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
            <form action="/auth/signout" method="post" className="hidden lg:block">
              <button className="inline-flex min-h-11 items-center gap-1 rounded-md px-3 text-sm font-medium hover:bg-neutral-100">
                <LogOut className="size-4" aria-hidden /> Sign out
              </button>
            </form>
            <details className="relative lg:hidden">
              <summary className="inline-flex size-11 cursor-pointer list-none items-center justify-center rounded-md hover:bg-neutral-100" aria-label="Menu">
                <Menu className="size-5" aria-hidden />
              </summary>
              <nav aria-label="Main" className="absolute right-0 mt-1 w-60 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg">
                {links.map((l) => (
                  <Link key={l.href} href={l.href} className="block rounded-md px-3 py-3 font-medium hover:bg-neutral-100">
                    {l.label}
                  </Link>
                ))}
                <form action="/auth/signout" method="post">
                  <button className="mt-1 flex w-full items-center gap-2 rounded-md border-t border-neutral-200 px-3 py-3 text-left font-medium hover:bg-neutral-100">
                    <LogOut className="size-4" aria-hidden /> Sign out
                  </button>
                </form>
              </nav>
            </details>
          </>
        ) : (
          <Link href="/login" className="rounded-md bg-black px-4 py-2 text-sm font-semibold text-white">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
