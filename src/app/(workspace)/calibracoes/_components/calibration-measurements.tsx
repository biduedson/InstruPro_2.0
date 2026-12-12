"use client";

import { ClipboardCheck, ArrowUp, ArrowDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { formatReadingOrigin } from "../_lib/calibration-reading-origin";
import type { CalibrationDraftPoint } from "../_lib/calibration-schema";
import { formatProcedurePoints, type MeasurementPlan } from "../../procedimentos/_lib/measurement-plan";
import type { Instrument } from "@/types/calibration";

const phases = ["As Found", "As Left"] as const;
const cycles = ["Ascendente", "Descendente"] as const;

type Props = {
  instrument: Instrument;
  points: CalibrationDraftPoint[];
  plan?: MeasurementPlan;
  phase: CalibrationDraftPoint["phase"];
  cycle: CalibrationDraftPoint["cycle"];
  onPhaseChange: (phase: CalibrationDraftPoint["phase"]) => void;
  onCycleChange: (cycle: CalibrationDraftPoint["cycle"]) => void;
  onPointChange: (pointIndex: number, key: "indicated" | "uncertainty" | "signal", value: string) => void;
  onAddPhase: () => void;
  onAddPoint: (percent: number) => void;
};

export function CalibrationMeasurements({
  instrument,
  points,
  plan,
  phase,
  cycle,
  onPhaseChange,
  onCycleChange,
  onPointChange,
  onAddPhase,
  onAddPoint,
}: Props) {
  const [customPoint, setCustomPoint] = useState("");
  const visiblePoints = points
    .map((point, index) => ({ point, index }))
    .filter(({ point }) => point.phase === phase && point.cycle === cycle)
    .sort((left, right) => cycle === "Ascendente"
      ? left.point.reference - right.point.reference
      : right.point.reference - left.point.reference);

  return (
    <section className="space-y-4">
      <div className="dashboard-panel-head">
        <div><h2>Medições e avaliação</h2><p>Informe indicação e incerteza expandida para cada ponto.</p></div>
        {!plan && <Button type="button" variant="outline" size="sm" onClick={onAddPhase}><Plus aria-hidden="true" /> Adicionar fase As Left</Button>}
      </div>
      <div className="flex flex-wrap gap-2">
        {(plan?.phases ?? phases.filter((item) => item === "As Found" || points.some((point) => point.phase === item))).map((item) => (
          <Button key={item} type="button" aria-pressed={phase === item} onClick={() => onPhaseChange(item)} size="sm" variant={phase === item ? "secondary" : "outline"}>
            <ClipboardCheck aria-hidden="true" />
            {item === "As Found" ? "Antes do ajuste · As Found" : "Após ajuste · As Left"}
          </Button>
        ))}
        <span className="mx-1 border-l border-border" aria-hidden="true" />
        {(plan?.cycles ?? cycles).map((item) => (
          <Button key={item} type="button" aria-pressed={cycle === item} onClick={() => onCycleChange(item)} size="sm" variant={cycle === item ? "secondary" : "outline"}>
            {item === "Ascendente" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
            {item}
          </Button>
        ))}
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead><tr><th>Ponto</th><th>Referência ({instrument.unit})</th><th>Indicado ({instrument.unit})</th><th>Incerteza expandida ({instrument.unit})</th>{instrument.output_signal === "4–20 mA" && <><th>Esperado (mA)</th><th>Sinal (mA)</th></>}<th>Erro (% span)</th></tr></thead>
            <tbody>
              {visiblePoints.map(({ point, index }) => {
                const span = instrument.range_max - instrument.range_min;
                const error = point.indicated === null ? null : ((point.indicated - point.reference) / span) * 100;
                const expectedSignal = 4 + ((point.reference - instrument.range_min) / span) * 16;
                const percent = point.point_index === undefined ? undefined : plan?.points[point.point_index - 1];
                const pointLabel = percent === undefined
                  ? `${Math.round(((point.reference - instrument.range_min) / span) * 100)}%`
                  : `${formatProcedurePoints([percent])}% · repetição ${point.repetition}`;
                const readingLabel = `${phase} ${cycle} ${pointLabel}`;
                return (
                  <tr key={readingLabel}>
                    <td>{pointLabel}</td>
                    <td>{Number(point.reference.toFixed(6))}</td>
                    <td><input aria-label={`Indicação ${readingLabel}`} type="number" step="any" required value={point.indicated ?? ""} onChange={(event) => onPointChange(index, "indicated", event.target.value)} className="w-28 rounded border border-border bg-background px-2 py-1.5 text-sm" />
                      {point.indication_origin && <small className="mt-1 block text-muted-foreground">{formatReadingOrigin(point.indication_origin)}</small>}
                    </td>
                    <td><input aria-label={`Incerteza ${readingLabel}`} type="number" step="any" min="0" required value={point.uncertainty ?? ""} onChange={(event) => onPointChange(index, "uncertainty", event.target.value)} className="w-28 rounded border border-border bg-background px-2 py-1.5 text-sm" /></td>
                    {instrument.output_signal === "4–20 mA" && <><td>{expectedSignal.toFixed(3)}</td><td><input aria-label={`Sinal ${readingLabel}`} type="number" step="any" value={point.signal ?? ""} onChange={(event) => onPointChange(index, "signal", event.target.value)} className="w-24 rounded border border-border bg-background px-2 py-1.5 text-sm" /></td></>}
                    <td>{error === null ? "—" : error.toFixed(3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {!plan && <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="calibration-custom-point" className="text-xs text-muted-foreground">Ponto adicional (% da faixa)</label>
        <input id="calibration-custom-point" type="number" min="0" max="100" step="any" value={customPoint} onChange={(event) => setCustomPoint(event.target.value)} className="w-28 rounded-md border border-border bg-background px-3 py-2 text-sm" />
        <Button type="button" variant="outline" size="sm" onClick={() => { if (customPoint !== "") { onAddPoint(Number(customPoint)); setCustomPoint(""); } }}><Plus aria-hidden="true" /> Adicionar ponto</Button>
      </div>}
    </section>
  );
}
