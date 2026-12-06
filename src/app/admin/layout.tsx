import Link from "next/link";
import { requireRole, isGensec } from "@/lib/session";

const LINKS = [
  ["/admin", "Issues"],
  ["/admin/report", "Monthly report"],
  ["/admin/ideas", "Ideas queue"],
  ["/admin/fund", "Campus Fund"],
  ["/admin/categories", "Categories & owners"],
  ["/admin/locations", "Locations & QR"],
  ["/admin/users", "Users & roles"],
  ["/admin/settings", "Settings"],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(isGensec);
  return (
    <div>
      <nav aria-label="Admin" className="no-print -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-neutral-200 px-4 pb-2">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium hover:bg-neutral-100">{label}</Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
