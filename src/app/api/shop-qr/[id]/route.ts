import QRCode from "qrcode";
import { shopById, shopQrPayload } from "@/domain/shops";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const shop = shopById((await context.params).id);
  if (!shop) {
    return new Response("Unknown shop", { status: 404 });
  }
  const svg = await QRCode.toString(shopQrPayload(shop.id), { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600" },
  });
}
