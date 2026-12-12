"use client";

import { Save, X } from "lucide-react";
import { useState, type SyntheticEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createInstrument, updateInstrument } from "@/app/_actions/instrument-actions";
import { Button } from "@/components/ui/button";
import { INSTRUMENT_CRITICALITIES, INSTRUMENT_OPERATIONAL_STATUSES } from "@/types/calibration";
import { INSTRUMENT_VARIABLES, OUTPUT_SIGNAL_SUGGESTIONS, UNIT_SUGGESTIONS, type InstrumentInput } from "../_lib/instrument-schema";

const blank: InstrumentInput = {
  tag: "", description: "", manufacturer: "", model: "", serial_number: "",
  location: "", area: "", variable: "Pressão", range_min: 0, range_max: 100,
  unit: "bar", output_signal: "4–20 mA", tolerance: 1, frequency_months: 12,
  technician: "", last_calibration: "", next_calibration: "",
};

type Props = {
  mode: "create" | "edit";
  id?: string;
  workspaceUnitId?: string;
  initial?: InstrumentInput;
  onSuccess?: () => void;
  onCancel?: () => void;
};

type Field = {
  name: keyof InstrumentInput;
  label: string;
  type?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: string;
  maxLength?: number;
  nullable?: boolean;
  options?: readonly string[];
};

const fields: Field[] = [
  { name: "tag", label: "TAG", required: true },
  { name: "kks", label: "KKS", maxLength: 120, nullable: true },
  { name: "description", label: "Descrição", required: true },
  { name: "manufacturer", label: "Fabricante" },
  { name: "model", label: "Modelo" },
  { name: "serial_number", label: "Número de série" },
  { name: "location", label: "Localização" },
  { name: "plant", label: "Planta", maxLength: 120, nullable: true },
  { name: "area", label: "Área / setor", required: true },
  { name: "variable", label: "Variável", required: true, options: INSTRUMENT_VARIABLES },
  { name: "range_min", label: "Faixa mínima", type: "number", required: true, step: "any" },
  { name: "range_max", label: "Faixa máxima", type: "number", required: true, step: "any" },
  { name: "unit", label: "Unidade", required: true },
  { name: "resolution", label: "Resolução (na unidade do instrumento)", type: "number", min: 0, step: "any", nullable: true },
  { name: "output_signal", label: "Sinal de saída" },
  { name: "tolerance", label: "Tolerância (%)", type: "number", required: true, min: 0.000001, step: "any" },
  { name: "frequency_months", label: "Frequência (meses)", type: "number", required: true, min: 1, max: 120 },
  { name: "technician", label: "Técnico de calibração" },
  { name: "responsible", label: "Responsável pelo instrumento", maxLength: 120, nullable: true },
  { name: "criticality", label: "Criticidade", nullable: true, options: INSTRUMENT_CRITICALITIES },
  { name: "operational_status", label: "Estado operacional", nullable: true, options: INSTRUMENT_OPERATIONAL_STATUSES },
  { name: "last_calibration", label: "Última calibração", type: "date" },
  { name: "next_calibration", label: "Próxima calibração", type: "date" },
];

const fieldClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";

function buildPayload(form: HTMLFormElement): Record<string, string | number | null> {
  const data = new FormData(form);
  return Object.fromEntries(fields.map((field) => {
    const value = String(data.get(field.name) ?? "");
    if (field.nullable && value.trim() === "") return [field.name, null];
    return [field.name, field.type === "number" ? Number(value) : value];
  }));
}

export function InstrumentForm({ mode, id, workspaceUnitId, initial, onSuccess, onCancel }: Props) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [unitOptions, setUnitOptions] = useState(
    UNIT_SUGGESTIONS[initial?.variable ?? blank.variable] ?? [],
  );

  const inventoryHref = workspaceUnitId ? "/instrumentos?unidade=" + workspaceUnitId : "/instrumentos";

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);
    const form = event.currentTarget;
    const payload = buildPayload(form);
    const result = mode === "create"
      ? await createInstrument({ ...payload, workspaceUnitId })
      : await updateInstrument({ id, ...payload });

    if (result.status === "error") {
      setErrorMessage(result.message);
      setIsSaving(false);
      return;
    }

    setIsSaving(false);
    router.refresh();
    if (onSuccess) {
      onSuccess();
    } else {
      router.push(inventoryHref);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => {
          const id = `instrument-${field.name}`;
          const defaultValue = initial ? initial[field.name] ?? "" : blank[field.name] ?? "";
          const suggestions = field.name === "unit" ? unitOptions
            : field.name === "output_signal" ? OUTPUT_SIGNAL_SUGGESTIONS : null;
          return (
            <div className="space-y-1.5" key={field.name}>
              <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
                {field.label}{field.required ? " *" : ""}
              </label>
              {field.options ? (
                <select id={id} name={field.name} required={field.required} defaultValue={defaultValue} className={fieldClass}
                  onChange={field.name === "variable" ? (event) => {
                    const variable = INSTRUMENT_VARIABLES.find((item) => item === event.target.value);
                    if (variable) setUnitOptions(UNIT_SUGGESTIONS[variable]);
                  } : undefined}>
                  {field.nullable && <option value="">Não informado</option>}
                  {field.options.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input id={id} name={field.name} type={field.type ?? "text"} required={field.required}
                  min={field.min} max={field.max} step={field.step} maxLength={field.maxLength}
                  defaultValue={defaultValue} className={fieldClass} list={suggestions ? `${id}-options` : undefined} />
              )}
              {suggestions && (
                <datalist id={`${id}-options`}>
                  {suggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}
                </datalist>
              )}
            </div>
          );
        })}
      </div>
      {errorMessage && <p className="rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger" role="alert">{errorMessage}</p>}
      <div className="sticky bottom-0 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border bg-popover/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <Button type="submit" disabled={isSaving}>
          <Save aria-hidden="true" />
          {isSaving ? "Salvando…" : mode === "create" ? "Salvar instrumento" : "Salvar alterações"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}><X aria-hidden="true" /> Cancelar</Button>
        ) : mode === "edit" ? (
          <Button type="button" variant="outline" render={<Link href={inventoryHref} />}><X aria-hidden="true" /> Cancelar</Button>
        ) : null}
      </div>
    </form>
  );
}
