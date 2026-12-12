"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, type SyntheticEvent } from "react";
import { Button } from "@/components/ui/button";
import { SIMULATOR_SCENARIOS, type SimulatorScenario } from "@/lib/device-bridge/simulator-transport";
import { ROLE_LABELS, SCENARIO_LABELS, SIMULATOR_PRESETS, simulatorInputSchema, type SimulatorProfile } from "../_lib/device-workspace";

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

const fieldClass = "block w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";

export function DeviceProfiles({ profiles, selected, scenario, busy, onSelect, onScenario, onAdd, onRemove }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function add(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = simulatorInputSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revise os dados do simulador.");
      return;
    }
    setError(null);
    await onAdd(parsed.data);
    form.reset();
  }

  return (
    <section className="dashboard-panel space-y-4" aria-labelledby="device-list-heading">
      <div className="dashboard-panel-head"><h2 id="device-list-heading">Simuladores</h2></div>
      {selected && (
        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="device-profile" className="text-sm font-medium">Dispositivo</label>
            <select id="device-profile" className={fieldClass} value={selected.id} disabled={busy}
              onChange={(event) => onSelect(event.target.value)}>
              {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="device-scenario" className="text-sm font-medium">Cenário de teste</label>
            <select id="device-scenario" className={fieldClass} value={scenario} disabled={busy}
              onChange={(event) => {
                const next = SIMULATOR_SCENARIOS.find((value) => value === event.target.value);
                if (next) onScenario(next);
              }}>
              {SIMULATOR_SCENARIOS.map((value) => <option key={value} value={value}>{SCENARIO_LABELS[value]}</option>)}
            </select>
          </div>
          <Button type="button" variant="outline" disabled={busy} onClick={onRemove}><Trash2 aria-hidden="true" /> Remover simulador selecionado</Button>
        </div>
      )}
      <details className="rounded-md border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Adicionar simulador</summary>
        <form onSubmit={add} className="mt-3 space-y-3">
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            <label className="block space-y-1 text-sm" htmlFor="simulator-name">
              <span>Nome</span><input id="simulator-name" name="name" required maxLength={80} className={fieldClass} />
            </label>
            <label className="block space-y-1 text-sm" htmlFor="simulator-preset">
              <span>Grandeza</span>
              <select id="simulator-preset" name="preset" className={fieldClass}>
                {Object.entries(SIMULATOR_PRESETS).map(([key, sample]) => <option key={key} value={key}>{sample.quantity}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm" htmlFor="simulator-role">
              <span>Papel</span>
              <select id="simulator-role" name="role" className={fieldClass} defaultValue="indication">
                {Object.entries(ROLE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <Button type="submit" variant="outline"><Plus aria-hidden="true" /> Cadastrar simulador</Button>
          </fieldset>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </form>
      </details>
    </section>
  );
}
