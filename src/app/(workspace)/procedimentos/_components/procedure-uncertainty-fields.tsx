"use client";

import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  budgetEditorSchema,
  calculateUncertainty,
  formatUncertainty,
  UNCERTAINTY_BASES,
  type UncertaintyBudget,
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

export function ProcedureUncertaintyFields({
  budget,
}: {
  budget: UncertaintyBudget | null;
}) {
  const [coverageFactor, setCoverageFactor] = useState(
    String(budget?.coverage_factor ?? 2),
  );
  const [components, setComponents] = useState<Component[]>(
    () =>
      budget?.components.map((item, index) => ({
        ...item,
        id: index,
        magnitude: String(item.magnitude),
        sensitivity: String(item.sensitivity),
        source_coverage_factor: String(item.source_coverage_factor ?? ""),
      })) ?? [],
  );
  const nextId = useRef(components.length);
  const input = { coverage_factor: coverageFactor, components };
  const parsed = budgetEditorSchema.safeParse(input);
  const preview =
    parsed.success && parsed.data ? calculateUncertainty(parsed.data) : null;

  function update(id: number, value: Partial<Component>): void {
    setComponents((current) =>
      current.map((item) => (item.id === id ? { ...item, ...value } : item)),
    );
  }

  return (
    <FieldSet className="min-w-0 border-t pt-4">
      <FieldLegend className="font-semibold">
        Orçamento de incerteza
      </FieldLegend>
      <p className="text-xs text-muted-foreground">
        Combine componentes independentes. O coeficiente de sensibilidade leva
        cada contribuição à unidade do procedimento.
      </p>
      <input
        type="hidden"
        name="uncertainty_budget"
        value={JSON.stringify(input)}
      />
      {components.length > 0 && (
        <Field className="max-w-xs gap-2">
          <FieldLabel htmlFor="procedure-coverage-factor">
            Fator de abrangência do resultado (k)
          </FieldLabel>
          <Input
            id="procedure-coverage-factor"
            inputMode="decimal"
            required
            value={coverageFactor}
            onChange={(event) => setCoverageFactor(event.target.value)}
          />
        </Field>
      )}
      {components.map((item, index) => (
        <FieldSet className="gap-3 rounded-md border p-3" key={item.id}>
          <FieldLegend className="text-sm font-medium">
            Componente {index + 1}
          </FieldLegend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Field className="gap-2">
              <FieldLabel
                htmlFor={"procedure-uncertainty-description-" + item.id}
              >
                Descrição
              </FieldLabel>
              <Input
                id={"procedure-uncertainty-description-" + item.id}
                required
                maxLength={120}
                value={item.description}
                onChange={(event) =>
                  update(item.id, { description: event.target.value })
                }
              />
            </Field>
            <Field className="gap-2">
              <FieldLabel htmlFor={"procedure-uncertainty-unit-" + item.id}>
                Unidade da entrada
              </FieldLabel>
              <Input
                id={"procedure-uncertainty-unit-" + item.id}
                required
                maxLength={32}
                value={item.unit}
                onChange={(event) =>
                  update(item.id, { unit: event.target.value })
                }
              />
            </Field>
            <Field className="gap-2">
              <FieldLabel htmlFor={"procedure-uncertainty-basis-" + item.id}>
                Distribuição ou origem
              </FieldLabel>
              <NativeSelect
                id={"procedure-uncertainty-basis-" + item.id}
                className="w-full"
                value={item.basis}
                onChange={(event) => {
                  const next = Object.keys(UNCERTAINTY_BASES).find(
                    (key) => key === event.target.value,
                  );
                  if (
                    next === "standard" ||
                    next === "rectangular" ||
                    next === "triangular" ||
                    next === "expanded"
                  ) {
                    update(item.id, { basis: next });
                  }
                }}
              >
                {Object.entries(UNCERTAINTY_BASES).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field className="gap-2">
              <FieldLabel
                htmlFor={"procedure-uncertainty-magnitude-" + item.id}
              >
                Magnitude na unidade da entrada
              </FieldLabel>
              <Input
                id={"procedure-uncertainty-magnitude-" + item.id}
                inputMode="decimal"
                required
                value={item.magnitude}
                onChange={(event) =>
                  update(item.id, { magnitude: event.target.value })
                }
              />
            </Field>
            <Field className="gap-2">
              <FieldLabel
                htmlFor={"procedure-uncertainty-sensitivity-" + item.id}
              >
                Coeficiente de sensibilidade
              </FieldLabel>
              <Input
                id={"procedure-uncertainty-sensitivity-" + item.id}
                inputMode="decimal"
                required
                value={item.sensitivity}
                onChange={(event) =>
                  update(item.id, { sensitivity: event.target.value })
                }
              />
            </Field>
            {item.basis === "expanded" && (
              <Field className="gap-2">
                <FieldLabel
                  htmlFor={"procedure-uncertainty-source-factor-" + item.id}
                >
                  Fator de abrangência de origem
                </FieldLabel>
                <Input
                  id={"procedure-uncertainty-source-factor-" + item.id}
                  inputMode="decimal"
                  required
                  value={item.source_coverage_factor}
                  onChange={(event) =>
                    update(item.id, {
                      source_coverage_factor: event.target.value,
                    })
                  }
                />
              </Field>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              if (components.length === 1) setCoverageFactor("2");
              setComponents((current) =>
                current.filter((part) => part.id !== item.id),
              );
            }}
          >
            <Trash2 aria-hidden="true" />
            Remover componente {index + 1}
          </Button>
        </FieldSet>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={components.length >= 100}
        onClick={() => {
          const id = nextId.current++;
          if (!components.length) setCoverageFactor("2");
          setComponents((current) => [
            ...current,
            {
              id,
              description: "",
              unit: "",
              basis: "standard",
              magnitude: "",
              sensitivity: "1",
              source_coverage_factor: "",
            },
          ]);
        }}
      >
        <Plus aria-hidden="true" /> Adicionar componente
      </Button>
      {preview && (
        <Alert role="status">
          <AlertDescription className="text-foreground">
            Combinada (u_c): {formatUncertainty(preview.combined)} · Expandida
            (U): {formatUncertainty(preview.expanded)}
          </AlertDescription>
        </Alert>
      )}
    </FieldSet>
  );
}
