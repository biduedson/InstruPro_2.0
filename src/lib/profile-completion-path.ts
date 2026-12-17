import { z } from "zod";
import { getInstrumentReturnPath } from "@/lib/instrument-path";

export function isProfileComplete(profile: { display_name: string; job_title: string }): boolean {
  return Boolean(profile.display_name.trim() && profile.job_title.trim());
}

export function getProfileReturnPath(value: unknown): string | null {
  const instrument = getInstrumentReturnPath(value);
  if (instrument) return instrument;
  if (value === "/unidades") return value;
  if (typeof value !== "string" || !value.startsWith("/unidades?")) return null;

  const unit = z.uuid().safeParse(new URLSearchParams(value.slice("/unidades?".length)).get("unidade"));
  return unit.success ? "/unidades?unidade=" + unit.data : null;
}

export function getProfileCompletionPath(value: unknown): string {
  const returnPath = getProfileReturnPath(value);
  return returnPath ? "/completar-perfil?" + new URLSearchParams({ retorno: returnPath }) : "/completar-perfil";
}
