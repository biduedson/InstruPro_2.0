"use client";

import type { Dispatch, SetStateAction } from "react";
import { ClipboardCheck } from "lucide-react";

export type CalibrationMetadata = {
  execution_date: string;
  technician: string;
  company: string;
  client: string;
  standard: string;
  traceability: string;
  procedure: string;
  ambient_temperature: string;
  humidity: string;
  observations: string;
};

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
};

export function CalibrationMetadataFields({ metadata, setMetadata, today }: Props) {
  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div>
          <h2 className="flex items-center gap-2"><ClipboardCheck size={16} className="text-primary" aria-hidden="true" />Dados de execução e rastreabilidade</h2>
          <p>Campos marcados com * são obrigatórios.</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => (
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
