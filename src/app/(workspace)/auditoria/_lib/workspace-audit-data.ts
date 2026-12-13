import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const auditEventSchema = z.object({
  id: z.coerce.number().int().positive(),
  actor_id: z.uuid(),
  actor_name: z.string(),
  event_kind: z.enum([
    "unit_review_policy_changed", "unit_access_changed", "instrument_critical_change",
    "calibration_certificate_opened", "calibration_certificate_print_requested", "calibration_certificate_signed", "calibration_certificate_verification_changed", "integration_credential_changed",
    "reference_pdf_download_requested", "report_export_prepared", "report_print_requested",
    "reference_certificate_invalidated", "procedure_published",
    "unit_nonconformity_policy_changed", "instrument_nonconformity_opened", "nonconformity_impact_updated",
    "nonconformity_treatment_saved", "instrument_nonconformity_closed",
  ]),
  entity_id: z.uuid().nullable(),
  before_values: z.json().nullable(),
  after_values: z.json().nullable(),
  details: z.json(),
  occurred_at: z.iso.datetime({ offset: true }),
});

export type WorkspaceAuditEvent = z.infer<typeof auditEventSchema>;

export async function getWorkspaceAudit(unitId?: string, before?: number): Promise<{
  events: WorkspaceAuditEvent[]; nextCursor: number | null; error: boolean;
}> {
  const supabase = await createSupabaseServerClient();
  const request = supabase.from("workspace_audit_events")
    .select("id, actor_id, actor_name, event_kind, entity_id, before_values, after_values, details, occurred_at")
    .order("id", { ascending: false }).limit(51);
  const scoped = unitId ? request.eq("workspace_unit_id", unitId) : request.is("workspace_unit_id", null);
  const { data, error } = await (before ? scoped.lt("id", before) : scoped);
  const parsed = z.array(auditEventSchema).safeParse(data);
  if (error || !parsed.success) return { events: [], nextCursor: null, error: true };

  const events = parsed.data.slice(0, 50);
  return { events, nextCursor: parsed.data.length > 50 ? (events.at(-1)?.id ?? null) : null, error: false };
}
