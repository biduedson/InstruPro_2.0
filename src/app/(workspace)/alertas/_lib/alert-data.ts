import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const alertLabels = {
  upcoming: "Próximo do vencimento", overdue: "Vencido", escalated: "Escalonado",
};

export const deliveryLabels = {
  delivered: "Disponível na caixa", queued: "Na fila", sending: "Em envio", retry: "Aguardando nova tentativa",
  accepted: "Aceito pelo provedor", failed: "Falhou", canceled: "Cancelado",
};

export const failureLabels: Record<string, string> = {
  outdated: "Política, destinatário ou vencimento mudou.",
  expired: "Prazo de entrega ou tentativas esgotados.",
  email_unavailable: "Conta sem e-mail confirmado.",
  provider_unreachable: "O provedor não respondeu.",
  provider_missing_receipt: "O provedor não retornou o protocolo.",
};

export const alertPageSize = 25;
const deliverySchema = z.object({
  id: z.uuid(), instrument_id: z.uuid().nullable(), instrument_tag: z.string(), recipient_label: z.string(),
  channel: z.enum(["in_app", "email"]), stage: z.enum(["upcoming", "overdue", "escalated"]),
  due_on: z.iso.date(), alert_on: z.iso.date(), state: z.enum(["delivered", "queued", "sending", "retry", "accepted", "failed", "canceled"]),
  attempts: z.number().int(), read_at: z.iso.datetime({ offset: true }).nullable(), failure_code: z.string().nullable(),
});

const policySchema = z.object({
  version: z.number().int(), enabled: z.boolean(), email_enabled: z.boolean(), lead_days: z.number().int(),
  repeat_days: z.number().int(), escalation_days: z.number().int(), recipients: z.array(z.uuid()), escalations: z.array(z.uuid()),
});
const memberSchema = z.object({ account_id: z.uuid(), label: z.string() });

export type AlertPolicy = z.infer<typeof policySchema>;
export type AlertDelivery = z.infer<typeof deliverySchema>;
export type AlertMember = z.infer<typeof memberSchema>;

export async function getAlertConfiguration(unitId: string) {
  const supabase = await createSupabaseServerClient();
  const [policy, members] = await Promise.all([
    supabase.from("calibration_alert_policies").select("version, enabled, email_enabled, lead_days, repeat_days, escalation_days, recipients, escalations")
      .eq("workspace_unit_id", unitId).maybeSingle(),
    supabase.rpc("list_calibration_alert_recipients", { target_unit: unitId }),
  ]);
  if (policy.error || members.error) return null;
  const defaults = { version: 0, enabled: false, email_enabled: false, lead_days: 30,
    repeat_days: 7, escalation_days: 7, recipients: [], escalations: [] };
  return { policy: policy.data ? policySchema.parse(policy.data) : defaults, members: z.array(memberSchema).parse(members.data) };
}

export async function getAlertDeliveries(unitId: string, history: boolean, page: number) {
  const supabase = await createSupabaseServerClient();
  const first = (page - 1) * alertPageSize;
  const query = supabase.from("calibration_alert_deliveries")
    .select("id, instrument_id, instrument_tag, recipient_label, channel, stage, due_on, alert_on, state, attempts, read_at, failure_code", { count: "exact" })
    .eq("workspace_unit_id", unitId).order("alert_on", { ascending: false }).order("id").range(first, first + alertPageSize - 1);
  if (!history) {
    const { data: auth, error } = await supabase.auth.getUser();
    if (error || !auth.user) return null;
    query.eq("recipient_id", auth.user.id).eq("channel", "in_app");
  }
  const { data, count, error } = await query;
  const parsed = z.array(deliverySchema).safeParse(data);
  return error || !parsed.success ? null : { items: parsed.data, count: count ?? 0 };
}
