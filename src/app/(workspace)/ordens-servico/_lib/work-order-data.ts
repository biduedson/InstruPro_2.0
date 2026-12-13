import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { workOrderEventAction, workOrderFileType, workOrderReportRowSchema, workOrderSchema, type ReportWorkOrder, type WorkOrderState } from "./work-order-schema";

const orderColumns = "id, number, workspace_unit_id, instrument_id, instrument_tag, title, description, requester_id, requester_name, executor_id, executor_name, priority, state, due_on, calibration_id, version";
export const WORK_ORDER_PAGE_SIZE = 25;

const executorSchema = z.object({ account_id: z.uuid(), label: z.string() });
const calibrationSchema = z.object({ id: z.uuid(), certificate_number: z.string(), execution_date: z.iso.date(), result: z.string() });
const eventSchema = z.object({
  id: z.number().int(), action: workOrderEventAction, actor_name: z.string(), note: z.string(),
  occurred_at: z.iso.datetime({ offset: true }), calibration_id: z.uuid().nullable(),
});
const fileSchema = z.object({ id: z.uuid(), file_name: z.string(), mime_type: workOrderFileType, size_bytes: z.number().int() });

export async function getWorkOrders(unitId: string, state: WorkOrderState | undefined, page: number) {
  const supabase = await createSupabaseServerClient();
  const first = (page - 1) * WORK_ORDER_PAGE_SIZE;
  const query = supabase.from("work_orders").select(orderColumns, { count: "exact" })
    .eq("workspace_unit_id", unitId).order("number", { ascending: false }).range(first, first + WORK_ORDER_PAGE_SIZE - 1);
  const { data, count, error } = await (state ? query.eq("state", state) : query);
  const parsed = z.array(workOrderSchema).safeParse(data);
  return error || !parsed.success ? null : { items: parsed.data, count: count ?? 0 };
}

export async function getWorkOrdersForReport(unitId: string, filters: {
  from?: string; to?: string; state?: WorkOrderState;
}): Promise<ReportWorkOrder[] | null> {
  const supabase = await createSupabaseServerClient();
  const schema = z.array(workOrderReportRowSchema);
  const orders: ReportWorkOrder[] = [];
  let cursor: number | undefined;
  do {
    const query = supabase.from("work_orders")
      .select(orderColumns + ", calibration:calibrations!work_orders_calibration_id_fkey(certificate_number)")
      .eq("workspace_unit_id", unitId).order("number", { ascending: false }).limit(250);
    if (cursor !== undefined) query.lt("number", cursor);
    if (filters.from) query.gte("due_on", filters.from);
    if (filters.to) query.lte("due_on", filters.to);
    if (filters.state) query.eq("state", filters.state);
    const { data, error } = await query;
    const parsed = schema.safeParse(data);
    if (error || !parsed.success) return null;
    orders.push(...parsed.data);
    cursor = parsed.data.at(-1)?.number;
  } while (cursor !== undefined);
  return orders;
}

export async function getWorkOrder(id: string) {
  const supabase = await createSupabaseServerClient();
  const result = await supabase.from("work_orders").select(orderColumns).eq("id", id).maybeSingle();
  if (result.error) throw new Error("Falha ao consultar a ordem de serviço.");
  return result.data ? workOrderSchema.parse(result.data) : null;
}

export async function getWorkOrderRecords(id: string) {
  const supabase = await createSupabaseServerClient();
  const [events, files, actor] = await Promise.all([
    supabase.from("work_order_events").select("id, action, actor_name, note, occurred_at, calibration_id")
      .eq("work_order_id", id).order("id", { ascending: false }).limit(100),
    supabase.from("work_order_attachments").select("id, file_name, mime_type, size_bytes")
      .eq("work_order_id", id).order("created_at"),
    supabase.auth.getUser(),
  ]);
  return {
    actorId: actor.data.user?.id,
    events: events.error ? null : z.array(eventSchema).parse(events.data),
    files: files.error ? null : z.array(fileSchema).parse(files.data),
  };
}

export async function getWorkOrderExecutors(unitId: string) {
  const supabase = await createSupabaseServerClient();
  const result = await supabase.rpc("list_work_order_executors", { target_unit: unitId });
  return result.error ? null : z.array(executorSchema).parse(result.data);
}

export async function getWorkOrderCalibrations(unitId: string, instrumentId: string, executorId: string) {
  const supabase = await createSupabaseServerClient();
  const result = await supabase.from("calibrations").select("id, certificate_number, execution_date, result")
    .eq("workspace_unit_id", unitId).eq("instrument_id", instrumentId).eq("user_id", executorId)
    .eq("review_state", "released").order("execution_date", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  return result.error ? null : z.array(calibrationSchema).parse(result.data);
}
