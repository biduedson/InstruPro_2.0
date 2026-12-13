import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { RecordForm } from "@/components/shared/record-form";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/types/calibration";
import { transitionWorkOrder } from "../_actions/work-order-actions";
import { getWorkOrderCalibrations, getWorkOrderExecutors } from "../_lib/work-order-data";
import type { WorkOrder, WorkOrderAction } from "../_lib/work-order-schema";

type Props = { item: WorkOrder; actorId?: string; canEdit: boolean; canManage: boolean };

export async function WorkOrderWorkflow({ item, actorId, canEdit, canManage }: Props) {
  if (!canEdit || item.state === "completed" || item.state === "canceled") return null;
  const isExecutor = !!actorId && actorId === item.executor_id;
  const canAssign = canManage && (item.state === "open" || item.state === "in_progress");
  const canStart = isExecutor && item.state === "open";
  const canSubmit = isExecutor && item.state === "in_progress" && !!actorId;
  const canReview = canManage && !isExecutor && item.state === "awaiting_approval";
  const canCancel = canManage || (actorId === item.requester_id && item.state === "open");
  if (!canAssign && !canStart && !canSubmit && !canReview && !canCancel) return null;

  const [executors, calibrations] = await Promise.all([
    canAssign ? getWorkOrderExecutors(item.workspace_unit_id) : null,
    canSubmit && actorId ? getWorkOrderCalibrations(item.workspace_unit_id, item.instrument_id, actorId) : null,
  ]);
  const action = (name: WorkOrderAction) => transitionWorkOrder.bind(null, item.id, item.version, name);
  return (
    <section className="dashboard-panel space-y-3">
      <h2 className="text-lg font-semibold">Ações da ordem</h2>
      {canAssign && (executors?.length ? <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">Atribuir executor</summary>
        {item.state === "in_progress" && <p className="mt-2 text-sm">Ao trocar o executor, a ordem volta ao estado Aberta.</p>}
        <div className="mt-3"><RecordForm action={action("assign")} idPrefix="assign" fields={[]} submitLabel="Atribuir executor">
          <label className="grid gap-1 text-sm">Executor
            <select name="executor" defaultValue={item.executor_id ?? ""} required className="instrument-filter-select">
              <option value="" disabled>Selecione o executor</option>
              {executors.map((person) => <option value={person.account_id} key={person.account_id}>{person.label}</option>)}
            </select>
          </label>
        </RecordForm></div>
      </details> : <p role={executors ? undefined : "alert"}>{executors ? "Nenhum executor ativo na unidade." : "Não foi possível consultar os executores."}</p>)}
      {canStart && <RecordForm action={action("start")} idPrefix="start" fields={[]} submitLabel="Iniciar execução" />}
      {canSubmit && <div className="space-y-3 rounded-lg border p-3">
        <Button variant="outline" render={<Link href={"/calibracoes?unidade=" + item.workspace_unit_id + "&tag=" + encodeURIComponent(item.instrument_tag)} />}>
          <FileCheck2 aria-hidden="true" /> Abrir calibrações do instrumento
        </Button>
        {calibrations?.length ? <RecordForm action={action("submit")} idPrefix="submit"
          fields={[{ name: "note", label: "Relato da execução", type: "textarea", maxLength: 2000 }]} submitLabel="Enviar para aprovação">
          <label className="grid gap-1 text-sm">Certificado da calibração liberada
            <select name="calibration" defaultValue="" required className="instrument-filter-select">
              <option value="" disabled>Selecione a calibração</option>
              {calibrations.map((record) => <option key={record.id} value={record.id}>
                {record.certificate_number} · {formatDateLabel(record.execution_date)} · {record.result}
              </option>)}
            </select>
          </label>
        </RecordForm> : <p role={calibrations ? undefined : "alert"}>
          {calibrations ? "Conclua uma calibração deste instrumento e aguarde a liberação para vincular o certificado."
            : "Não foi possível consultar as calibrações."}
        </p>}
      </div>}
      {canReview && <div className="grid gap-3 sm:grid-cols-2">
        <RecordForm action={action("approve")} idPrefix="approve"
          fields={[{ name: "note", label: "Justificativa da aprovação", type: "textarea", maxLength: 2000 }]} submitLabel="Aprovar ordem" />
        <RecordForm action={action("return")} idPrefix="return"
          fields={[{ name: "note", label: "Correção solicitada", type: "textarea", maxLength: 2000 }]} submitLabel="Devolver para execução" />
      </div>}
      {canCancel && <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">Cancelar ordem</summary>
        <div className="mt-3"><RecordForm action={action("cancel")} idPrefix="cancel"
          fields={[{ name: "note", label: "Motivo do cancelamento", type: "textarea", maxLength: 2000 }]} submitLabel="Cancelar ordem" /></div>
      </details>}
    </section>
  );
}
