"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { ClipboardCheck, ArrowUp, ArrowDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { formatReadingOrigin } from "../_lib/calibration-reading-origin";
import type { CalibrationDraftPoint } from "../_lib/calibration-schema";
import {
  formatProcedurePoints,
  type MeasurementPlan,
} from "../../procedimentos/_lib/measurement-plan";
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
  onPointChange: (
    pointIndex: number,
    key: "indicated" | "uncertainty" | "signal",
    value: string,
  ) => void;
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
    .sort((left, right) =>
      cycle === "Ascendente"
        ? left.point.reference - right.point.reference
        : right.point.reference - left.point.reference,
    );

  return (
    <section
      className="space-y-4"
      aria-labelledby="calibration-measurement-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>
            <h2 id="calibration-measurement-heading">Medições e avaliação</h2>
          </CardTitle>
          <CardDescription>
            Informe indicação e incerteza expandida para cada ponto.
          </CardDescription>
        </div>
        {!plan && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onAddPhase}
          >
            <Plus aria-hidden="true" /> Adicionar fase As Left
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {(
          plan?.phases ??
          phases.filter(
            (item) =>
              item === "As Found" ||
              points.some((point) => point.phase === item),
          )
        ).map((item) => (
          <Button
            key={item}
            type="button"
            aria-pressed={phase === item}
            onClick={() => onPhaseChange(item)}
            size="sm"
            variant={phase === item ? "secondary" : "outline"}
          >
            <ClipboardCheck aria-hidden="true" />
            {item === "As Found"
              ? "Antes do ajuste · As Found"
              : "Após ajuste · As Left"}
          </Button>
        ))}
        <span className="mx-1 border-l border-border" aria-hidden="true" />
        {(plan?.cycles ?? cycles).map((item) => (
          <Button
            key={item}
            type="button"
            aria-pressed={cycle === item}
            onClick={() => onCycleChange(item)}
            size="sm"
            variant={cycle === item ? "secondary" : "outline"}
          >
            {item === "Ascendente" ? (
              <ArrowUp aria-hidden="true" />
            ) : (
              <ArrowDown aria-hidden="true" />
            )}
            {item}
          </Button>
        ))}
      </div>
      <Table aria-label="Grade de medições" className="border-y">
        <TableHeader>
          <TableRow>
            <TableHead>Ponto</TableHead>
            <TableHead>Referência ({instrument.unit})</TableHead>
            <TableHead>Indicado ({instrument.unit})</TableHead>
            <TableHead>Incerteza expandida ({instrument.unit})</TableHead>
            {instrument.output_signal === "4–20 mA" && (
              <>
                <TableHead>Esperado (mA)</TableHead>
                <TableHead>Sinal (mA)</TableHead>
              </>
            )}
            <TableHead>Erro (% span)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visiblePoints.map(({ point, index }) => {
            const span = instrument.range_max - instrument.range_min;
            const error =
              point.indicated === null
                ? null
                : ((point.indicated - point.reference) / span) * 100;
            const expectedSignal =
              4 + ((point.reference - instrument.range_min) / span) * 16;
            const percent =
              point.point_index === undefined
                ? undefined
                : plan?.points[point.point_index - 1];
            const pointLabel =
              percent === undefined
                ? `${Math.round(((point.reference - instrument.range_min) / span) * 100)}%`
                : `${formatProcedurePoints([percent])}% · repetição ${point.repetition}`;
            const readingLabel = `${phase} ${cycle} ${pointLabel}`;
            return (
              <TableRow key={readingLabel}>
                <TableCell>{pointLabel}</TableCell>
                <TableCell>{Number(point.reference.toFixed(6))}</TableCell>
                <TableCell>
                  <Input
                    aria-label={`Indicação ${readingLabel}`}
                    type="number"
                    step="any"
                    required
                    value={point.indicated ?? ""}
                    onChange={(event) =>
                      onPointChange(index, "indicated", event.target.value)
                    }
                    className="w-28"
                  />
                  {point.indication_origin && (
                    <small className="mt-1 block text-muted-foreground">
                      {formatReadingOrigin(point.indication_origin)}
                    </small>
                  )}
                </TableCell>
                <TableCell>
                  <Input
                    aria-label={`Incerteza ${readingLabel}`}
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={point.uncertainty ?? ""}
                    onChange={(event) =>
                      onPointChange(index, "uncertainty", event.target.value)
                    }
                    className="w-28"
                  />
                </TableCell>
                {instrument.output_signal === "4–20 mA" && (
                  <>
                    <TableCell>{expectedSignal.toFixed(3)}</TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Sinal ${readingLabel}`}
                        type="number"
                        step="any"
                        value={point.signal ?? ""}
                        onChange={(event) =>
                          onPointChange(index, "signal", event.target.value)
                        }
                        className="w-24"
                      />
                    </TableCell>
                  </>
                )}
                <TableCell>{error === null ? "—" : error.toFixed(3)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {!plan && (
        <div className="flex flex-wrap items-center gap-2">
          <FieldLabel
            htmlFor="calibration-custom-point"
            className="text-xs text-muted-foreground"
          >
            Ponto adicional (% da faixa)
          </FieldLabel>
          <Input
            id="calibration-custom-point"
            type="number"
            min="0"
            max="100"
            step="any"
            value={customPoint}
            onChange={(event) => setCustomPoint(event.target.value)}
            className="w-28"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (customPoint !== "") {
                onAddPoint(Number(customPoint));
                setCustomPoint("");
              }
            }}
          >
            <Plus aria-hidden="true" /> Adicionar ponto
          </Button>
        </div>
      )}
    </section>
  );
}
