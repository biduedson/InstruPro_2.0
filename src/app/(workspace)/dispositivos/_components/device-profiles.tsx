"use client";

import { Card, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel, FieldSet } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState, type SyntheticEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  SIMULATOR_SCENARIOS,
  type SimulatorScenario,
} from "@/lib/device-bridge/simulator-transport";
import {
  ROLE_LABELS,
  SCENARIO_LABELS,
  SIMULATOR_PRESETS,
  simulatorInputSchema,
  type SimulatorProfile,
} from "../_lib/device-workspace";

type Props = {
  profiles: SimulatorProfile[];
  selected?: SimulatorProfile;
  scenario: SimulatorScenario;
  busy: boolean;
  onSelect: (id: string) => void;
  onScenario: (scenario: SimulatorScenario) => void;
  onAdd: (input: Omit<SimulatorProfile, "id">) => Promise<void>;
  onRemove: () => void;
};

export function DeviceProfiles({
  profiles,
  selected,
  scenario,
  busy,
  onSelect,
  onScenario,
  onAdd,
  onRemove,
}: Props) {
  const [error, setError] = useState<string | null>(null);

  async function add(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = simulatorInputSchema.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Revise os dados do simulador.",
      );
      return;
    }
    setError(null);
    await onAdd(parsed.data);
    form.reset();
  }

  return (
    <Card role="region" className="px-4" aria-labelledby="device-list-heading">
      <CardTitle>
        <h2 id="device-list-heading">Simuladores</h2>
      </CardTitle>
      {selected && (
        <div className="space-y-3">
          <Field className="gap-2">
            <FieldLabel htmlFor="device-profile">Dispositivo</FieldLabel>
            <NativeSelect
              id="device-profile"
              className="w-full"
              value={selected.id}
              disabled={busy}
              onChange={(event) => onSelect(event.target.value)}
            >
              {profiles.map((profile) => (
                <NativeSelectOption key={profile.id} value={profile.id}>
                  {profile.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field className="gap-2">
            <FieldLabel htmlFor="device-scenario">Cenário de teste</FieldLabel>
            <NativeSelect
              id="device-scenario"
              className="w-full"
              value={scenario}
              disabled={busy}
              onChange={(event) => {
                const next = SIMULATOR_SCENARIOS.find(
                  (value) => value === event.target.value,
                );
                if (next) onScenario(next);
              }}
            >
              {SIMULATOR_SCENARIOS.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {SCENARIO_LABELS[value]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" /> Remover simulador selecionado
          </Button>
        </div>
      )}
      <Collapsible className="rounded-md border border-border p-3">
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left"
            />
          }
        >
          <ChevronDown
            aria-hidden="true"
            className="motion-safe:transition-transform group-aria-expanded:rotate-180"
          />
          Adicionar simulador
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted className="mt-3">
          <form onSubmit={add} className="space-y-3">
            <FieldSet disabled={busy} className="min-w-0 gap-3">
              <Field className="gap-2">
                <FieldLabel htmlFor="simulator-name">Nome</FieldLabel>
                <Input
                  id="simulator-name"
                  name="name"
                  required
                  maxLength={80}
                  className="w-full"
                />
              </Field>
              <Field className="gap-2">
                <FieldLabel htmlFor="simulator-preset">Grandeza</FieldLabel>
                <NativeSelect
                  id="simulator-preset"
                  name="preset"
                  className="w-full"
                >
                  {Object.entries(SIMULATOR_PRESETS).map(([key, sample]) => (
                    <NativeSelectOption key={key} value={key}>
                      {sample.quantity}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <Field className="gap-2">
                <FieldLabel htmlFor="simulator-role">Papel</FieldLabel>
                <NativeSelect
                  id="simulator-role"
                  name="role"
                  className="w-full"
                  defaultValue="indication"
                >
                  {Object.entries(ROLE_LABELS).map(([key, label]) => (
                    <NativeSelectOption key={key} value={key}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <Button type="submit" variant="outline">
                <Plus aria-hidden="true" /> Cadastrar simulador
              </Button>
            </FieldSet>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </form>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
