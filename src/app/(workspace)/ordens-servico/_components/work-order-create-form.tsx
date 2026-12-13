import { RecordForm } from "@/components/shared/record-form";
import { getInstruments } from "../../instrumentos/_lib/instrument-data";
import { createWorkOrder } from "../_actions/work-order-actions";
import { priorityLabels, workOrderPriority } from "../_lib/work-order-schema";

export async function WorkOrderCreateForm({ unitId, today }: { unitId: string; today: string }) {
  const inventory = await getInstruments({ workspaceUnitId: unitId, all: true });
  if (inventory.errorMessage) return <p role="alert">{inventory.errorMessage}</p>;
  if (!inventory.instruments.length) return <p>Cadastre um instrumento na unidade para abrir uma ordem.</p>;

  return (
    <details className="dashboard-panel">
      <summary className="cursor-pointer font-semibold">Abrir ordem de serviço</summary>
      <div className="mt-4">
        <RecordForm idPrefix="create-order" action={createWorkOrder.bind(null, unitId)} submitLabel="Criar ordem"
          fields={[
            { name: "title", label: "Título", maxLength: 120 },
            { name: "description", label: "Descrição do serviço", type: "textarea", maxLength: 2000 },
            { name: "due", label: "Prazo", type: "date", value: today },
          ]}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Instrumento
              <select name="instrument" required defaultValue="" className="instrument-filter-select">
                <option value="" disabled>Selecione o instrumento</option>
                {inventory.instruments.map((item) => <option key={item.id} value={item.id}>{item.tag} · {item.description}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Prioridade
              <select name="priority" defaultValue="normal" className="instrument-filter-select">
                {workOrderPriority.options.map((priority) => <option key={priority} value={priority}>{priorityLabels[priority]}</option>)}
              </select>
            </label>
          </div>
        </RecordForm>
      </div>
    </details>
  );
}
