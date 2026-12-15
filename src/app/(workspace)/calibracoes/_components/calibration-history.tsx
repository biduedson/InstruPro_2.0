import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import Link from "next/link";
import { z } from "zod";
import { ChevronDown, FileCheck2, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateLabel, type Instrument } from "@/types/calibration";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";

const snapshotSchema = z.object({
  tag: z.string(),
  description: z.string(),
  range_min: z.number(),
  range_max: z.number(),
  unit: z.string(),
  tolerance: z.number(),
  frequency_months: z.number(),
});

function getSnapshot(value: unknown) {
  const parsed = snapshotSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function CalibrationHistory({
  calibrations,
  instruments,
  workspaceUnitId,
}: {
  calibrations: CalibrationRecord[];
  instruments: Instrument[];
  workspaceUnitId?: string;
}) {
  const tags = new Map(instruments.map((instrument) => [instrument.id, instrument.tag]));

  const certificateScope = workspaceUnitId ? "&unidade=" + encodeURIComponent(workspaceUnitId) : "";

  return (
    <Card role="region" aria-labelledby="calibration-history-heading">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <h2 id="calibration-history-heading" className="flex items-center gap-2"><History size={16} className="text-primary" aria-hidden="true" />Histórico de calibrações</h2>
          <Badge variant="secondary">{calibrations.length} registros</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table aria-labelledby="calibration-history-heading">
          <TableHeader><TableRow><TableHead>Certificado</TableHead><TableHead>Instrumento</TableHead><TableHead>Data</TableHead><TableHead>Executante</TableHead><TableHead>Erro máximo (% span)</TableHead><TableHead>Resultado</TableHead><TableHead><span className="sr-only">Certificado</span></TableHead></TableRow></TableHeader>
          <TableBody>
            {calibrations.map((calibration) => {
              const snapshot = getSnapshot(calibration.snapshot);
              const approved = calibration.result === "Aprovado";
              return (
                <TableRow key={calibration.id}>
                  <TableCell>
                    <Collapsible>
                      <CollapsibleTrigger
                        render={<Button type="button" variant="ghost" className="group h-auto min-h-8 whitespace-normal max-w-full justify-start font-mono text-xs text-primary" />}
                      >
                        <ChevronDown aria-hidden="true" className="motion-safe:transition-transform group-aria-expanded:rotate-180" />
                        {calibration.certificate_number}
                      </CollapsibleTrigger>
                      <CollapsibleContent className="min-w-[240px] py-2 text-xs text-muted-foreground">
                        <p>Faixa registrada: {snapshot ? `${snapshot.range_min} a ${snapshot.range_max} ${snapshot.unit}` : "indisponível"}</p>
                        <p>Tolerância registrada: {snapshot ? `${snapshot.tolerance}%` : "indisponível"}</p>
                        <p>Instrumento à época: {snapshot ? `${snapshot.tag} · ${snapshot.description}` : "indisponível"}</p>
                        {calibration.procedure_snapshot && <p>Revisão executada · {calibration.procedure}</p>}
                        <p>Pontos registrados: {Array.isArray(calibration.points) ? calibration.points.length : 0}</p>
                      </CollapsibleContent>
                    </Collapsible>
                  </TableCell>
                  <TableCell>{snapshot?.tag ?? tags.get(calibration.instrument_id) ?? "—"}</TableCell>
                  <TableCell>{formatDateLabel(calibration.execution_date)}</TableCell>
                  <TableCell>{calibration.technician}</TableCell>
                  <TableCell>{calibration.max_error.toFixed(3)}%</TableCell>
                  <TableCell><Badge variant={approved ? "outline" : "destructive"} className={approved ? "border-success/30 bg-success-soft text-success" : undefined}>{calibration.result}</Badge></TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Abrir certificado ${calibration.certificate_number}`}
                      title="Abrir certificado"
                      render={<Link href={`/certificados?id=${encodeURIComponent(calibration.id)}${certificateScope}`} />}
                    >
                      <FileCheck2 size={15} aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!calibrations.length && (
          <Empty><EmptyHeader><EmptyTitle>Nenhuma calibração registrada.</EmptyTitle></EmptyHeader></Empty>
        )}
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>Decisão calculada e persistida pelo trigger do banco</span>
        <span>Registros imutáveis</span>
      </CardFooter>
    </Card>
  );
}
