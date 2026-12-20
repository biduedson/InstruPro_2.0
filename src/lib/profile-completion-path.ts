import { z } from "zod";
import { getInstrumentReturnPath } from "@/lib/instrument-path";
import { getCompleteCertificateReturnPath } from "@/lib/certificate-verification-path";

export function isProfileComplete(profile: { display_name: string; job_title: string }): boolean {
  return Boolean(profile.display_name.trim() && profile.job_title.trim());
}

export function getProfileReturnPath(value: unknown): string | null {
  const privatePath = getInstrumentReturnPath(value) ?? getCompleteCertificateReturnPath(value);
  if (privatePath) return privatePath;
  if (value === "/unidades") return value;
  if (typeof value !== "string" || !value.startsWith("/unidades?")) return null;

  const unit = z.uuid().safeParse(new URLSearchParams(value.slice("/unidades?".length)).get("unidade"));
  return unit.success ? "/unidades?unidade=" + unit.data : null;
}

export function getProfileCompletionPath(value: unknown): string {
  const returnPath = getProfileReturnPath(value);
  return returnPath ? "/completar-perfil?" + new URLSearchParams({ retorno: returnPath }) : "/completar-perfil";
}
