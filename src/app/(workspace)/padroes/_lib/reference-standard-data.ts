import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { certificateRowSchema, standardRowSchema, type ReferenceCertificate, type ReferenceStandard } from "./reference-standard-schema";

const standardColumns = "id, code, description, manufacturer, model, serial_number, quantity, unit, range_min, range_max, resolution, uncertainty, location, status";
const certificateColumns = "id, issuer, certificate_number, revision, issued_on, valid_until, quantity, unit, range_min, range_max, uncertainty, scope, results, traceability, document_url, pdf:reference_certificate_pdfs!reference_certificate_pdfs_certificate_owner_fkey(certificate_id), invalidation:reference_certificate_invalidations!reference_invalidations_certificate_fkey(invalidated_by, invalidated_at, reason), affected_calibrations:calibrations!calibrations_reference_certificate_fkey(id, certificate_number, execution_date, result, impact_events:reference_impact_events!reference_impact_events_calibration_fkey(id, recorded_by, recorded_at, outcome, responsible, notes, evidence_url))";

export async function getReferenceStandards(): Promise<ReferenceStandard[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("reference_standards").select(standardColumns).order("code");
  if (error) return null;
  const parsed = z.array(standardRowSchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function getReferenceStandard(id: string): Promise<ReferenceStandard | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("reference_standards").select(standardColumns).eq("id", id).maybeSingle();
  if (error) throw new Error("Não foi possível carregar o padrão.");
  if (!data) return null;
  return standardRowSchema.parse(data);
}

export async function getReferenceCertificates(standardId: string): Promise<ReferenceCertificate[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("reference_standard_certificates").select(certificateColumns).eq("affected_calibrations.review_state", "released")
    .eq("standard_id", standardId).order("issued_on", { ascending: false }).order("revision", { ascending: false });
  if (error) return null;
  const parsed = z.array(certificateRowSchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}
