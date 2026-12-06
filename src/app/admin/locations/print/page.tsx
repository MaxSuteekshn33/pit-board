import QRCode from "qrcode";
import { requireRole, isGensec } from "@/lib/session";
import { appBaseUrl } from "@/lib/env";
import { PrintButton } from "./print-button";
import type { Location } from "@/lib/types";

export const metadata = { title: "Print QR codes" };

export default async function PrintQrPage({ searchParams }: { searchParams: Promise<{ codes?: string | string[] }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(isGensec);
  const wanted = sp.codes ? (Array.isArray(sp.codes) ? sp.codes : sp.codes.split(",")) : null;
  let q = supabase.from("locations").select("*").eq("active", true).order("building").order("floor").order("code");
  if (wanted) q = q.in("code", wanted.map((c) => c.toUpperCase()));
  const { data } = await q;
  const locations = (data ?? []) as Location[];
  const codes = await Promise.all(
    locations.map(async (l) => ({ l, svg: await QRCode.toString(`${appBaseUrl()}/r/${l.code}`, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) })),
  );
  const pages: (typeof codes)[] = [];
  for (let i = 0; i < codes.length; i += 6) pages.push(codes.slice(i, i + 6));

  return (
    <div>
      <style>{`@page { size: A4; margin: 10mm; } @media print { main { padding: 0 !important; max-width: none !important; } .qr-page { break-after: page; } .qr-page:last-child { break-after: auto; } }`}</style>
      <div className="no-print mb-4 flex items-center gap-3">
        <PrintButton />
        <span className="text-neutral-700">{locations.length} codes on {pages.length} A4 page{pages.length === 1 ? "" : "s"}.</span>
      </div>
      {pages.map((page, i) => (
        <section key={i} className="qr-page mx-auto mb-8 grid h-[277mm] w-[190mm] grid-cols-2 grid-rows-3 gap-[6mm] print:mb-0">
          {page.map(({ l, svg }) => (
            <div key={l.code} className="flex flex-col items-center justify-center rounded-lg border-2 border-black p-[4mm] text-center">
              <p className="text-[11pt] font-bold uppercase tracking-wide" style={{ color: "#c93a12" }}>Pit Board</p>
              <div className="w-[52mm]" dangerouslySetInnerHTML={{ __html: svg }} />
              <p className="mt-[2mm] text-[14pt] font-bold leading-tight">{l.name}</p>
              <p className="text-[11pt]">Scan to report a problem here</p>
              <p className="font-mono text-[8pt] text-neutral-600">{l.code}</p>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
