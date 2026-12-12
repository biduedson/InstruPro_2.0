import { CALIBRATION_CYCLES, CALIBRATION_PHASES } from "@/types/calibration";
import { formatProcedurePoints, MAX_PROCEDURE_READINGS, type MeasurementPlan } from "../_lib/measurement-plan";

const fieldStyle = "block w-full rounded-md border border-border bg-background px-3 py-2 text-sm";

export function ProcedureMeasurementFields({ plan }: { plan: MeasurementPlan }) {
  return (
    <fieldset className="space-y-4 border-t border-border pt-4">
      <legend className="font-semibold">Configuração das medições</legend>
      <div>
        <label htmlFor="procedure-points" className="block text-sm font-medium">Pontos em percentual da faixa</label>
        <textarea id="procedure-points" name="measurement_points" className={fieldStyle} rows={2} required
          defaultValue={formatProcedurePoints(plan.points)} maxLength={1500} aria-describedby="procedure-points-help" />
        <p id="procedure-points-help" className="text-xs text-muted-foreground">Separe os pontos com ponto e vírgula. Exemplo: 0; 12,5; 50; 100.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Sentidos de medição</legend>
          {CALIBRATION_CYCLES.map((cycle) => (
            <label className="flex items-center gap-2 text-sm" key={cycle}>
              <input type="checkbox" name="measurement_cycles" value={cycle} defaultChecked={plan.cycles.includes(cycle)} /> {cycle}
            </label>
          ))}
        </fieldset>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Fases</legend>
          {CALIBRATION_PHASES.map((phase) => (
            <label className="flex items-center gap-2 text-sm" key={phase}>
              <input type="checkbox" name="measurement_phases" value={phase} defaultChecked={plan.phases.includes(phase)} /> {phase}
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="procedure-repetitions" className="block text-sm font-medium">Repetições por ponto, sentido e fase</label>
          <input type="number" name="measurement_repetitions" id="procedure-repetitions" className={fieldStyle}
            required min={1} max={MAX_PROCEDURE_READINGS} step={1} defaultValue={plan.repetitions} />
        </div>
      </div>
    </fieldset>
  );
}
