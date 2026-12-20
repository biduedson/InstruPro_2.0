import "server-only";

import QRCode from "qrcode";
import { z } from "zod";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CertificateVerificationLink = { code: string; url: string; qrImage: string };
type VerificationLinkResult = { link: CertificateVerificationLink | null; failed: boolean };

export async function getCertificateVerificationLink(id: string, revision: number): Promise<VerificationLinkResult> {
  const supabase = await createSupabaseServerClient();
  const result = await supabase.from("calibration_certificate_verification_links").select("token")
    .eq("calibration_id", id).eq("revision", revision).is("revoked_at", null).maybeSingle();
  if (result.error) return { link: null, failed: true };
  if (!result.data) return { link: null, failed: false };
  const token = z.uuidv4().safeParse(result.data.token);
  if (!token.success) return { link: null, failed: true };
  const url = new URL("/verificar-certificado", getPublicSupabaseEnvironment().NEXT_PUBLIC_SITE_URL);
  url.searchParams.set("codigo", token.data);
  const qrImage = await QRCode.toDataURL(url.href, { errorCorrectionLevel: "M", margin: 4, width: 328 });
  return { link: { code: token.data, url: url.href, qrImage }, failed: false };
}
