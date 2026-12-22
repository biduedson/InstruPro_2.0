import { CALIBRATION_VARIABLES } from "@/types/calibration";
import { addReferenceCertificate } from "../_actions/reference-standard-actions";
import type { ReferenceStandard } from "../_lib/reference-standard-schema";
import {
  RecordForm,
  type RecordFormField,
} from "@/components/shared/record-form";

export function ReferenceCertificateForm({
  standard,
}: {
  standard: ReferenceStandard;
}) {
  const fields: RecordFormField[] = [
    { name: "issuer", label: "Laboratório emissor", maxLength: 160 },
    {
      name: "certificate_number",
      label: "Número do certificado",
      maxLength: 120,
    },
    { name: "revision", label: "Revisão", type: "number", value: 1 },
    { name: "issued_on", label: "Data de emissão", type: "date" },
    { name: "valid_until", label: "Válido até", type: "date" },
    {
      name: "quantity",
      label: "Grandeza",
      options: CALIBRATION_VARIABLES,
      value: standard.quantity,
    },
    {
      name: "unit",
      label: "Unidade do certificado",
      maxLength: 32,
      value: standard.unit,
    },
    {
      name: "range_min",
      label: "Faixa certificada mínima",
      type: "number",
      value: standard.range_min,
    },
    {
      name: "range_max",
      label: "Faixa certificada máxima",
      type: "number",
      value: standard.range_max,
    },
    {
      name: "uncertainty",
      label: "Incerteza expandida certificada",
      type: "number",
      value: standard.uncertainty,
    },
    {
      name: "scope",
      label: "Escopo certificado",
      type: "textarea",
      maxLength: 2000,
    },
    {
      name: "results",
      label: "Resultados",
      type: "textarea",
      maxLength: 4000,
      optional: true,
    },
    {
      name: "traceability",
      label: "Cadeia de rastreabilidade",
      type: "textarea",
      maxLength: 2000,
    },
    {
      name: "document_url",
      label: "Link HTTPS para o certificado",
      type: "url",
      maxLength: 2048,
      optional: true,
    },
  ];
  return (
    <RecordForm
      idPrefix="reference-certificate"
      fields={fields}
      action={addReferenceCertificate.bind(null, standard.id)}
      submitLabel="Registrar revisão"
    />
  );
}
