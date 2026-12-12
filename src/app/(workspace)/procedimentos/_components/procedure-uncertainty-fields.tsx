"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  budgetEditorSchema, calculateUncertainty, formatUncertainty, UNCERTAINTY_BASES, type UncertaintyBudget,
} from "../_lib/uncertainty-budget";

type Component = {
  id: number;
  description: string;
  unit: string;
  basis: keyof typeof UNCERTAINTY_BASES;
  magnitude: string;
  sensitivity: string;
  source_coverage_factor: string;
};

const inputStyle = "w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm";

export function ProcedureUncertaintyFields({ budget }: { budget: UncertaintyBudget | null }) {
  const [coverageFactor, setCoverageFactor] = useState(String(budget?.coverage_factor ?? 2));
  const [components, setComponents] = useState<Component[]>(() => budget?.components.map((item, index) => ({
    ...item, id: index, magnitude: String(item.magnitude), sensitivity: String(item.sensitivity),
    source_coverage_factor: String(item.source_coverage_factor ?? ""),
  })) ?? []);
  const nextId = useRef(components.length);
  const input = { coverage_factor: coverageFactor, components };
  const parsed = budgetEditorSchema.safeParse(input);
  const preview = parsed.success && parsed.data ? calculateUncertainty(parsed.data) : null;

  function update(id: number, value: Partial<Component>): void {
    setComponents((current) => current.map((item) => item.id === id ? { ...item, ...value } : item));
  }

  return (
    <fieldset className="space-y-3 border-t border-border pt-4">
      <legend className="font-semibold">Orçamento de incerteza</legend>
      <p className="text-xs text-muted-foreground">Combine componentes independentes. O coeficiente de sensibilidade leva cada contribuição à unidade do procedimento.</p>
      <input type="hidden" name="uncertainty_budget" value={JSON.stringify(input)} />
      {components.length > 0 && (
        <label className="block max-w-xs text-sm">
          Fator de abrangência do resultado (k)
          <input className={inputStyle} inputMode="decimal" required value={coverageFactor}
            onChange={(event) => setCoverageFactor(event.target.value)} />
        </label>
      )}
      {components.map((item, index) => (
        <fieldset className="space-y-2 rounded-md border border-border p-3" key={item.id}>
          <legend className="text-sm font-medium">Componente {index + 1}</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm">Descrição
              <input className={inputStyle} required maxLength={120} value={item.description}
                onChange={(event) => update(item.id, { description: event.target.value })} />
            </label>
            <label className="text-sm">Unidade da entrada
              <input className={inputStyle} required maxLength={32} value={item.unit}
                onChange={(event) => update(item.id, { unit: event.target.value })} />
            </label>
            <label className="text-sm">Distribuição ou origem
              <select className={inputStyle} value={item.basis} onChange={(event) => {
                const next = Object.keys(UNCERTAINTY_BASES).find((key) => key === event.target.value);
                if (next === "standard" || next === "rectangular" || next === "triangular" || next === "expanded") {
                  update(item.id, { basis: next });
                }
              }}>
                {Object.entries(UNCERTAINTY_BASES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="text-sm">Magnitude na unidade da entrada
              <input className={inputStyle} inputMode="decimal" required value={item.magnitude}
                onChange={(event) => update(item.id, { magnitude: event.target.value })} />
            </label>
            <label className="text-sm">Coeficiente de sensibilidade
              <input className={inputStyle} inputMode="decimal" required value={item.sensitivity}
                onChange={(event) => update(item.id, { sensitivity: event.target.value })} />
            </label>
            {item.basis === "expanded" && (
              <label className="text-sm">Fator de abrangência de origem
                <input className={inputStyle} inputMode="decimal" required value={item.source_coverage_factor}
                  onChange={(event) => update(item.id, { source_coverage_factor: event.target.value })} />
              </label>
            )}
          </div>
          <Button type="button" variant="ghost" onClick={() => {
            if (components.length === 1) setCoverageFactor("2");
            setComponents((current) => current.filter((part) => part.id !== item.id));
          }}>
            <Trash2 aria-hidden="true" />
            Remover componente {index + 1}
          </Button>
        </fieldset>
      ))}
      <Button type="button" variant="outline" disabled={components.length >= 100} onClick={() => {
        const id = nextId.current++;
        if (!components.length) setCoverageFactor("2");
        setComponents((current) => [...current, {
          id, description: "", unit: "", basis: "standard", magnitude: "", sensitivity: "1", source_coverage_factor: "",
        }]);
      }}><Plus aria-hidden="true" /> Adicionar componente</Button>
      {preview && <p className="text-sm" aria-live="polite">
        Combinada (u_c): {formatUncertainty(preview.combined)} · Expandida (U): {formatUncertainty(preview.expanded)}
      </p>}
    </fieldset>
  );
}
