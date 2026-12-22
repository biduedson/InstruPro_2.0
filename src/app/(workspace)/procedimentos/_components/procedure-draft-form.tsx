import {
  RecordForm,
  type RecordFormField,
} from "@/components/shared/record-form";
import { CALIBRATION_VARIABLES } from "@/types/calibration";
import { saveCalibrationProcedureDraft } from "../_actions/procedure-actions";
import { DEFAULT_MEASUREMENT_PLAN } from "../_lib/measurement-plan";
import { ProcedureMeasurementFields } from "./procedure-measurement-fields";
import { ProcedureUncertaintyFields } from "./procedure-uncertainty-fields";
import type { ProcedureRevision } from "../_lib/procedure-schema";

type Props = { procedureId: string; draft: ProcedureRevision };

export function ProcedureDraftForm({ procedureId, draft }: Props) {
  const fields: RecordFormField[] = [
    {
      name: "title",
      label: "Título da revisão",
      value: draft.title,
      maxLength: 160,
    },
    {
      name: "quantity",
      label: "Grandeza",
      options: ["", ...CALIBRATION_VARIABLES],
      value: draft.quantity,
      optional: true,
    },
    {
      name: "unit",
      label: "Unidade",
      value: draft.unit,
      maxLength: 32,
      optional: true,
    },
    {
      name: "range_min",
      label: "Faixa mínima",
      value: draft.range_min,
      type: "number",
      optional: true,
    },
    {
      name: "range_max",
      label: "Faixa máxima",
      value: draft.range_max,
      type: "number",
      optional: true,
    },
    {
      name: "responsible",
      label: "Responsável técnico",
      value: draft.responsible,
      maxLength: 160,
      optional: true,
    },
    {
      name: "method",
      label: "Método",
      value: draft.method,
      type: "textarea",
      maxLength: 4000,
      optional: true,
    },
    {
      name: "acceptance_criteria",
      label: "Critério de aceitação",
      value: draft.acceptance_criteria,
      type: "textarea",
      maxLength: 4000,
      optional: true,
    },
  ];
  return (
    <RecordForm
      idPrefix="procedure-draft"
      fields={fields}
      submitLabel="Salvar rascunho"
      action={saveCalibrationProcedureDraft.bind(
        null,
        procedureId,
        draft.id,
        draft.updated_at,
      )}
    >
      <ProcedureMeasurementFields
        plan={draft.measurement_plan ?? DEFAULT_MEASUREMENT_PLAN}
      />
      <ProcedureUncertaintyFields budget={draft.uncertainty_budget} />
    </RecordForm>
  );
}
