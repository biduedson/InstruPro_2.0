import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calibrationRecordColumns, persistedCalibrationSchema } from "../../calibracoes/_lib/calibration-record";
import { parseCertificate, type Certificate } from "./certificate-data";
import { certificateEditionSchema, type CertificateSignature } from "./certificate-edition";

const choiceSchema = z.object({
  id: z.uuid(), certificate_number: z.string(), execution_date: z.string(),
  technician: z.string(), result: z.string(),
  snapshot: z.object({ tag: z.string(), variable: z.string(), description: z.string().optional().catch(undefined) }),
});
const revisionSchema = z.object({ revision: z.number().int().positive() });

export type CertificateChoice = z.infer<typeof choiceSchema>;

export async function getAuditReadyCertificates(unitId?: string, selectedId?: string, selectedRevision?: number): Promise<{
  choices: CertificateChoice[]; selected: Certificate | null; errorMessage: string | null;
  signature: CertificateSignature | null; revisions: number[];
}> {
  const supabase = await createSupabaseServerClient();
  const request = supabase.from("calibrations")
    .select("id, certificate_number, execution_date, technician, result, snapshot")
    .eq("review_state", "released").order("execution_date", { ascending: false });
  const [list, editions] = await Promise.all([
    unitId ? request.eq("workspace_unit_id", unitId) : request.is("workspace_unit_id", null),
    selectedId ? supabase.from("calibration_certificate_editions").select("revision")
      .eq("calibration_id", selectedId).order("revision", { ascending: false }) : null,
  ]);
  const choices = (list.data ?? []).flatMap((row) => {
    const choice = choiceSchema.safeParse(row);
    return choice.success ? [choice.data] : [];
  });
  if (!selectedId || editions?.error) return {
    choices, selected: null, signature: null, revisions: [],
    errorMessage: editions?.error ? "Não foi possível consultar o histórico das revisões."
      : list.error ? "Não foi possível consultar os certificados." : null,
  };
  const revisions = z.array(revisionSchema).parse(editions?.data ?? []).map((item) => item.revision);
  const revision = selectedRevision ?? revisions[0] ?? 0;
  let selected: Certificate | null = null;
  let signature: CertificateSignature | null = null;
  let integrityError = false;
  if (revision > 0) {
    const edition = await supabase.rpc("access_calibration_certificate_edition", {
      target_certificate: selectedId, target_unit: unitId ?? null, target_revision: revision, access_kind: "open",
    }).maybeSingle();
    const record = certificateEditionSchema.safeParse(edition.data);
    if (record.success) {
      const { calibration, ...signed } = record.data.payload;
      selected = parseCertificate(calibration);
      signature = { ...signed, fingerprint: record.data.fingerprint };
    }
    integrityError = edition.error?.message === "certificate_integrity_failed";
  } else {
    const original = await supabase.rpc("access_audited_calibration_certificate", {
      target_certificate: selectedId, target_unit: unitId ?? null, access_kind: "open",
    }).select(calibrationRecordColumns).maybeSingle();
    const record = persistedCalibrationSchema.safeParse(original.data);
    selected = record.success ? parseCertificate(record.data) : null;
  }

  const errorMessage = integrityError ? "A verificação de integridade desta revisão falhou."
    : !selected ? "O documento solicitado está indisponível para este inventário."
      : list.error ? "Não foi possível consultar os certificados." : null;
  return { choices, selected, signature: selected ? signature : null, revisions: selected ? revisions : [], errorMessage };
}
