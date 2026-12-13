import { z } from "zod";

export const workOrderState = z.enum(["open", "in_progress", "awaiting_approval", "completed", "canceled"]);
export const workOrderPriority = z.enum(["low", "normal", "high", "urgent"]);
export const workOrderAction = z.enum(["assign", "start", "submit", "approve", "return", "cancel"]);
export const workOrderEventAction = z.enum(["create", ...workOrderAction.options, "attach"]);
export const workOrderFileType = z.enum(["application/pdf", "image/png", "image/jpeg"]);
export const WORK_ORDER_MAX_FILE_SIZE = 2 * 1024 * 1024;

export const stateLabels = {
  open: "Aberta", in_progress: "Em execução", awaiting_approval: "Aguardando aprovação", completed: "Concluída", canceled: "Cancelada",
};
export const priorityLabels = { low: "Baixa", normal: "Normal", high: "Alta", urgent: "Urgente" };
export const eventLabels = {
  create: "Criação", assign: "Atribuição", start: "Início da execução", submit: "Envio para aprovação",
  approve: "Aprovação", return: "Devolução", cancel: "Cancelamento", attach: "Anexo incluído",
};

export const workOrderSchema = z.object({
  id: z.uuid(), number: z.number().int().positive(), workspace_unit_id: z.uuid(), instrument_id: z.uuid(),
  instrument_tag: z.string(), title: z.string(), description: z.string(), requester_id: z.uuid(), requester_name: z.string(),
  executor_id: z.uuid().nullable(), executor_name: z.string().nullable(), priority: workOrderPriority,
  state: workOrderState, due_on: z.iso.date(), calibration_id: z.uuid().nullable(), version: z.number().int().positive(),
});

export type WorkOrder = z.infer<typeof workOrderSchema>;
export type WorkOrderState = z.infer<typeof workOrderState>;
export type WorkOrderAction = z.infer<typeof workOrderAction>;

export const workOrderReportRowSchema = workOrderSchema.extend({
  calibration: z.object({ certificate_number: z.string() }).nullable(),
});
export type ReportWorkOrder = z.infer<typeof workOrderReportRowSchema>;
