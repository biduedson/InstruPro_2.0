import { CALIBRATION_VARIABLES } from "@/types/calibration";
import { saveReferenceStandard } from "../_actions/reference-standard-actions";
import {
  REFERENCE_STANDARD_STATUSES,
  type ReferenceStandard,
} from "../_lib/reference-standard-schema";
import {
  RecordForm,
  type RecordFormField,
} from "@/components/shared/record-form";

export function ReferenceStandardForm({
  standard,
}: {
  standard?: ReferenceStandard;
}) {
  const fields: RecordFormField[] = [
    {
      name: "code",
      label: "Código do padrão",
      maxLength: 80,
      value: standard?.code,
    },
    {
      name: "description",
      label: "Descrição",
      maxLength: 160,
      value: standard?.description,
    },
    {
      name: "manufacturer",
      label: "Fabricante",
      maxLength: 120,
      value: standard?.manufacturer,
      optional: true,
    },
    {
      name: "model",
      label: "Modelo",
      maxLength: 120,
      value: standard?.model,
      optional: true,
    },
    {
      name: "serial_number",
      label: "Número de série",
      maxLength: 120,
      value: standard?.serial_number,
      optional: true,
    },
    {
      name: "location",
      label: "Localização",
      maxLength: 160,
      value: standard?.location,
      optional: true,
    },
    {
      name: "quantity",
      label: "Grandeza",
      options: CALIBRATION_VARIABLES,
      value: standard?.quantity ?? CALIBRATION_VARIABLES[0],
    },
    { name: "unit", label: "Unidade", maxLength: 32, value: standard?.unit },
    {
      name: "status",
      label: "Estado do padrão",
      options: REFERENCE_STANDARD_STATUSES,
      value: standard?.status ?? "Ativo",
    },
    {
      name: "range_min",
      label: "Faixa mínima",
      type: "number",
      value: standard?.range_min,
    },
    {
      name: "range_max",
      label: "Faixa máxima",
      type: "number",
      value: standard?.range_max,
    },
    {
      name: "resolution",
      label: "Resolução na unidade do padrão",
      type: "number",
      value: standard?.resolution,
      optional: true,
    },
    {
      name: "uncertainty",
      label: "Incerteza expandida na unidade do padrão",
      type: "number",
      value: standard?.uncertainty,
      optional: true,
    },
  ];
  return (
    <RecordForm
      idPrefix="standard"
      fields={fields}
      action={saveReferenceStandard.bind(null, standard?.id ?? null)}
      submitLabel={standard ? "Salvar alterações" : "Cadastrar padrão"}
    />
  );
}
