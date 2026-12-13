import QRCode from "qrcode";
import { instrumentDetailPath } from "@/lib/instrument-path";

export type InstrumentQr = { url: URL; png: string };

export async function generateInstrumentQr(id: string, siteUrl: string): Promise<InstrumentQr> {
  const url = new URL(instrumentDetailPath(id), siteUrl);
  const png = await QRCode.toDataURL(url.href, { errorCorrectionLevel: "M", margin: 4, width: 480 });
  return { url, png };
}
