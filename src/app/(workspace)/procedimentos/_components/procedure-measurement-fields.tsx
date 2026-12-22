import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CALIBRATION_CYCLES, CALIBRATION_PHASES } from "@/types/calibration";
import {
  formatProcedurePoints,
  MAX_PROCEDURE_READINGS,
  type MeasurementPlan,
} from "../_lib/measurement-plan";

export function ProcedureMeasurementFields({
  plan,
}: {
  plan: MeasurementPlan;
}) {
  return (
    <FieldSet className="min-w-0 border-t pt-4">
      <FieldLegend>Configuração das medições</FieldLegend>
      <Field className="gap-2">
        <FieldLabel htmlFor="procedure-points">
          Pontos em percentual da faixa
        </FieldLabel>
        <Textarea
          id="procedure-points"
          name="measurement_points"
          rows={2}
          required
          defaultValue={formatProcedurePoints(plan.points)}
          maxLength={1500}
          aria-describedby="procedure-points-help"
        />
        <p id="procedure-points-help" className="text-xs text-muted-foreground">
          Separe os pontos com ponto e vírgula. Exemplo: 0; 12,5; 50; 100.
        </p>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <FieldSet className="gap-2">
          <FieldLegend variant="label">Sentidos de medição</FieldLegend>
          {CALIBRATION_CYCLES.map((cycle, index) => (
            <Field orientation="horizontal" key={cycle}>
              <Checkbox
                id={"procedure-cycle-" + index}
                name="measurement_cycles"
                value={cycle}
                defaultChecked={plan.cycles.includes(cycle)}
              />
              <FieldLabel htmlFor={"procedure-cycle-" + index}>
                {cycle}
              </FieldLabel>
            </Field>
          ))}
        </FieldSet>
        <FieldSet className="gap-2">
          <FieldLegend variant="label">Fases</FieldLegend>
          {CALIBRATION_PHASES.map((phase, index) => (
            <Field orientation="horizontal" key={phase}>
              <Checkbox
                id={"procedure-phase-" + index}
                name="measurement_phases"
                value={phase}
                defaultChecked={plan.phases.includes(phase)}
              />
              <FieldLabel htmlFor={"procedure-phase-" + index}>
                {phase}
              </FieldLabel>
            </Field>
          ))}
        </FieldSet>
        <Field className="gap-2">
          <FieldLabel htmlFor="procedure-repetitions">
            Repetições por ponto, sentido e fase
          </FieldLabel>
          <Input
            type="number"
            name="measurement_repetitions"
            id="procedure-repetitions"
            required
            min={1}
            max={MAX_PROCEDURE_READINGS}
            step={1}
            defaultValue={plan.repetitions}
          />
        </Field>
      </div>
    </FieldSet>
  );
}
