"use server";

import { REPORT_FILE_KEYS } from "@/app/(workspace)/relatorios/_lib/report-selection";
import { z } from "zod";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const auditExportSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("report"), unitId: z.uuid().optional(), report: z.enum([...REPORT_FILE_KEYS, "relatorios"]), format: z.enum(["xlsx", "pdf", "print"]) }),
  z.object({ kind: z.literal("certificate"), unitId: z.uuid().optional(), certificateId: z.uuid(), revision: z.number().int().positive().optional() }),
]);

export async function authorizeAuditedExport(input: unknown): Promise<{ allowed: boolean }> {
  const parsed = auditExportSchema.safeParse(input);
  if (!parsed.success) return { allowed: false };
  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return { allowed: false };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { allowed: false };
  }

  if (parsed.data.kind === "report") {
    const result = await supabase.rpc("record_audited_report_export", {
      target_unit: parsed.data.unitId ?? null,
      report_key: parsed.data.report,
      file_format: parsed.data.format,
    });
    return { allowed: !result.error };
  }

  if (parsed.data.revision) {
    const edition = await supabase.rpc("access_calibration_certificate_edition", {
      target_certificate: parsed.data.certificateId,
      target_unit: parsed.data.unitId ?? null,
      target_revision: parsed.data.revision,
      access_kind: "print",
    }).select("fingerprint").maybeSingle();
    return { allowed: !edition.error && Boolean(edition.data) };
  }

  const result = await supabase.rpc("access_audited_calibration_certificate", {
    target_certificate: parsed.data.certificateId,
    target_unit: parsed.data.unitId ?? null,
    access_kind: "print",
  }).select("id").maybeSingle();
  return { allowed: !result.error && Boolean(result.data) };
}
