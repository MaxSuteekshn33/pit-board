import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { appBaseUrl } from "@/lib/env";

// PNG QR code for a location: APP_BASE_URL/r/<code>
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{1,30}$/.test(code)) return NextResponse.json({ error: "bad code" }, { status: 400 });
  const png = await QRCode.toBuffer(`${appBaseUrl()}/r/${code}`, { type: "png", width: 1024, margin: 2, errorCorrectionLevel: "M" });
  const headers: Record<string, string> = { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" };
  if (request.nextUrl.searchParams.get("download")) headers["Content-Disposition"] = `attachment; filename="pit-board-${code}.png"`;
  return new NextResponse(new Uint8Array(png), { headers });
}
