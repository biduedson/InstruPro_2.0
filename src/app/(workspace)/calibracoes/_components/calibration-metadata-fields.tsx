"use client";

import type { Dispatch, SetStateAction } from "react";
import { ClipboardCheck } from "lucide-react";
import type { ProcedureChoice } from "../_lib/procedure-choice";
import type { ReferenceChoice } from "../_lib/reference-choice";
import { CalibrationReferenceField } from "./calibration-reference-field";

import type { CalibrationMetadata } from "../_lib/calibration-schema";

type FieldKey = keyof CalibrationMetadata;

const fields: { key: FieldKey; label: string; required?: boolean; type?: string }[] = [
  { key: "execution_date", label: "Data de execução", type: "date", required: true },
  { key: "technician", label: "Profissional executante", required: true },
  { key: "company", label: "Empresa executante", required: true },
  { key: "client", label: "Cliente", required: true },
  { key: "standard", label: "Padrão utilizado / certificado", required: true },
  { key: "traceability", label: "Rastreabilidade metrológica", required: true },
  { key: "procedure", label: "Procedimento utilizado", required: true },
  { key: "ambient_temperature", label: "Temperatura ambiente (°C)" },
  { key: "humidity", label: "Umidade relativa (%)" },
];

type Props = {
  metadata: CalibrationMetadata;
  setMetadata: Dispatch<SetStateAction<CalibrationMetadata>>;
  today: string;
  procedureId: string;
  procedureChoices: ProcedureChoice[] | null;
  onProcedureChange: (id: string) => void;
  referenceId: string;
  referenceChoices: ReferenceChoice[] | null;
  onReferenceChange: (id: string) => void;
};

export function CalibrationMetadataFields({ metadata, setMetadata, today, procedureId, procedureChoices, onProcedureChange, referenceId, referenceChoices, onReferenceChange }: Props) {
  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div>
          <h2 className="flex items-center gap-2"><ClipboardCheck size={16} className="text-primary" aria-hidden="true" />Dados de execução e rastreabilidade</h2>
          <p>Campos marcados com * são obrigatórios.</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        <CalibrationReferenceField value={referenceId} choices={referenceChoices} date={metadata.execution_date} onChange={onReferenceChange} />
        <div className="space-y-1.5">
          <label htmlFor="calibration-procedure-revision" className="text-xs font-medium text-muted-foreground">Revisão do procedimento</label>
          <select id="calibration-procedure-revision" value={procedureId} onChange={(event) => onProcedureChange(event.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">Informar procedimento manualmente</option>
            {procedureId && !procedureChoices?.some((choice) => choice.id === procedureId) &&
              <option value={procedureId} disabled>Revisão salva indisponível</option>}
            {procedureChoices?.map((choice) => (
              <option key={choice.id} value={choice.id}>{choice.procedure.code} · rev. {choice.revision} · {choice.title}</option>
            ))}
          </select>
          {procedureChoices === null && <p className="text-xs text-muted-foreground">Não foi possível carregar as revisões publicadas.</p>}
          {procedureChoices?.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma revisão publicada com plano cobre este instrumento.</p>}
        </div>
        {fields.filter((field) =>
          (!procedureId || field.key !== "procedure") &&
          (!referenceId || (field.key !== "standard" && field.key !== "traceability")),
        ).map((field) => (
          <div className="space-y-1.5" key={field.key}>
            <label htmlFor={`calibration-${field.key}`} className="text-xs font-medium text-muted-foreground">
              {field.label}{field.required ? " *" : ""}
            </label>
            <input
              id={`calibration-${field.key}`}
              type={field.type ?? "text"}
              required={field.required}
              max={field.type === "date" ? today : undefined}
              value={metadata[field.key]}
              onChange={(event) => setMetadata((current) => ({ ...current, [field.key]: event.target.value }))}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        ))}
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
          <label htmlFor="calibration-observations" className="text-xs font-medium text-muted-foreground">Observações técnicas / ajuste realizado</label>
          <textarea
            id="calibration-observations"
            rows={3}
            value={metadata.observations}
            onChange={(event) => setMetadata((current) => ({ ...current, observations: event.target.value }))}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>
    </section>
  );
}
