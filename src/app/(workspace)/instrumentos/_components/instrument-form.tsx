"use client";

import { useState, type SyntheticEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createInstrument, updateInstrument } from "@/app/_actions/instrument-actions";
import { Button } from "@/components/ui/button";
import { INSTRUMENT_VARIABLES, type InstrumentInput } from "../_lib/instrument-schema";

const blank: InstrumentInput = {
  tag: "", description: "", manufacturer: "", model: "", serial_number: "",
  location: "", area: "", variable: "Pressão", range_min: 0, range_max: 100,
  unit: "bar", output_signal: "4–20 mA", tolerance: 1, frequency_months: 12,
  technician: "", last_calibration: "", next_calibration: "",
};

type Props = {
  mode: "create" | "edit";
  id?: string;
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
};

const fields: Field[] = [
  { name: "tag", label: "Tag", required: true },
  { name: "description", label: "Descrição", required: true },
  { name: "manufacturer", label: "Fabricante" },
  { name: "model", label: "Modelo" },
  { name: "serial_number", label: "Número de série" },
  { name: "location", label: "Localização" },
  { name: "area", label: "Área", required: true },
  { name: "range_min", label: "Faixa mínima", type: "number", required: true, step: "any" },
  { name: "range_max", label: "Faixa máxima", type: "number", required: true, step: "any" },
  { name: "unit", label: "Unidade", required: true },
  { name: "output_signal", label: "Sinal de saída" },
  { name: "tolerance", label: "Tolerância (%)", type: "number", required: true, min: 0.000001, step: "any" },
  { name: "frequency_months", label: "Frequência (meses)", type: "number", required: true, min: 1, max: 120 },
  { name: "technician", label: "Técnico responsável" },
  { name: "last_calibration", label: "Última calibração", type: "date" },
  { name: "next_calibration", label: "Próxima calibração", type: "date" },
];

function formValue(form: HTMLFormElement, name: keyof InstrumentInput): string {
  return String(new FormData(form).get(name) ?? "");
}

function buildPayload(form: HTMLFormElement): Record<string, string | number> {
  return Object.fromEntries(
    fields.map((field) => {
      const value = formValue(form, field.name);
      return [field.name, field.type === "number" ? Number(value) : value];
    }),
  );
}

export function InstrumentForm({ mode, id, initial, onSuccess, onCancel }: Props) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);
    const form = event.currentTarget;
    const payload = buildPayload(form);
    const result = mode === "create"
      ? await createInstrument(payload)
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
      router.push("/instrumentos");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => (
          <div className="space-y-1.5" key={field.name}>
            <label htmlFor={`instrument-${field.name}`} className="text-xs font-medium text-muted-foreground">
              {field.label}{field.required ? " *" : ""}
            </label>
            <input
              id={`instrument-${field.name}`}
              name={field.name}
              type={field.type ?? "text"}
              required={field.required}
              min={field.min}
              max={field.max}
              step={field.step}
              defaultValue={initial?.[field.name] ?? blank[field.name]}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        ))}
        <div className="space-y-1.5">
          <label htmlFor="instrument-variable" className="text-xs font-medium text-muted-foreground">Variável *</label>
          <select
            id="instrument-variable"
            name="variable"
            required
            defaultValue={initial?.variable ?? blank.variable}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          >
            {INSTRUMENT_VARIABLES.map((variable) => <option key={variable}>{variable}</option>)}
          </select>
        </div>
      </div>
      {errorMessage && <p className="rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger" role="alert">{errorMessage}</p>}
      <div className="sticky bottom-0 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border bg-popover/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Salvando…" : mode === "create" ? "Salvar instrumento" : "Salvar alterações"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
        ) : mode === "edit" ? (
          <Button type="button" variant="outline" render={<Link href="/instrumentos" />}>Cancelar</Button>
        ) : null}
      </div>
    </form>
  );
}
