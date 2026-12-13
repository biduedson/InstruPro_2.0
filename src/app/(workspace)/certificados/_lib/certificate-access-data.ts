import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calibrationRecordColumns, persistedCalibrationSchema } from "../../calibracoes/_lib/calibration-record";
import { parseCertificate, type Certificate } from "./certificate-data";

const choiceSchema = z.object({
  id: z.uuid(), certificate_number: z.string(), execution_date: z.string(),
  technician: z.string(), result: z.string(),
  snapshot: z.object({ tag: z.string(), variable: z.string() }),
});

export type CertificateChoice = z.infer<typeof choiceSchema>;

export async function getAuditReadyCertificates(unitId?: string, selectedId?: string): Promise<{
  choices: CertificateChoice[]; selected: Certificate | null; errorMessage: string | null;
}> {
  const supabase = await createSupabaseServerClient();
  const request = supabase.from("calibrations")
    .select("id, certificate_number, execution_date, technician, result, snapshot")
    .eq("review_state", "released").order("execution_date", { ascending: false });
  const [list, selected] = await Promise.all([
    unitId ? request.eq("workspace_unit_id", unitId) : request.is("workspace_unit_id", null),
    selectedId ? supabase.rpc("access_audited_calibration_certificate", {
      target_certificate: selectedId, target_unit: unitId ?? null, access_kind: "open",
    }).select(calibrationRecordColumns).maybeSingle() : null,
  ]);
  const choices = (list.data ?? []).flatMap((row) => {
    const choice = choiceSchema.safeParse(row);
    return choice.success ? [choice.data] : [];
  });
  const record = persistedCalibrationSchema.safeParse(selected?.data);
  const certificate = record.success ? parseCertificate(record.data) : null;
  const errorMessage = list.error ? "Não foi possível consultar os certificados."
    : selectedId && !certificate ? "O certificado solicitado está indisponível para este inventário." : null;
  return { choices, selected: certificate, errorMessage };
}
