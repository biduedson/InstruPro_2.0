import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatReadingOrigin } from "../../calibracoes/_lib/calibration-reading-origin";
import type { Certificate } from "../_lib/certificate-data";
import { guardPercent } from "../_lib/certificate-data";

type Props = {
  certificate: Certificate;
};

export function CertificateMeasurementTable({ certificate }: Props) {
  const plannedPoints = certificate.procedure_snapshot?.measurement_plan.points;
  const span = certificate.snapshot.range_max - certificate.snapshot.range_min;

  return (
    <section className="overflow-hidden rounded-lg border border-border print:overflow-visible">
      <h3 className="certificate-table-heading print:break-after-avoid">
        Medições registradas
      </h3>
      <div className="print:[&>[data-slot=table-container]]:overflow-visible">
        <Table
          aria-label="Medições registradas"
          className="print:text-xs print:[&_th]:whitespace-normal print:[&_td]:whitespace-normal"
        >
          <TableHeader>
            <TableRow>
              <TableHead>Fase</TableHead>
              <TableHead>Ciclo</TableHead>
              <TableHead>Ponto (%)</TableHead>
              <TableHead title="Referência">Ref.</TableHead>
              <TableHead>Indicação</TableHead>
              <TableHead>Origem da indicação</TableHead>
              <TableHead>Erro</TableHead>
              <TableHead>U</TableHead>
              <TableHead>|erro| + U (% span)</TableHead>
              <TableHead>Resultado do ponto</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {certificate.points.map((point, index) => {
              const guard = guardPercent(point, certificate.snapshot);
              const approved = guard <= certificate.snapshot.tolerance;
              const plannedPercent =
                point.point_index === undefined
                  ? undefined
                  : plannedPoints?.[point.point_index - 1];
              return (
                <TableRow key={`${certificate.id}-${index}`}>
                  <TableCell>{point.phase}</TableCell>
                  <TableCell>
                    {point.cycle}
                    {point.repetition !== undefined && (
                      <>
                        <br />
                        Repetição {point.repetition}
                      </>
                    )}
                  </TableCell>
                  <TableCell>
                    {plannedPercent ??
                      Math.round(
                        ((point.reference - certificate.snapshot.range_min) /
                          span) *
                          100,
                      )}
                    %
                  </TableCell>
                  <TableCell>{point.reference}</TableCell>
                  <TableCell>{point.indicated}</TableCell>
                  <TableCell>
                    {formatReadingOrigin(point.indication_origin)}
                  </TableCell>
                  <TableCell>
                    {(point.indicated - point.reference).toFixed(4)}
                  </TableCell>
                  <TableCell>{point.uncertainty}</TableCell>
                  <TableCell>{guard.toFixed(3)}</TableCell>
                  <TableCell>
                    <Badge
                      variant={approved ? "outline" : "destructive"}
                      className={
                        approved
                          ? "border-success/30 bg-success-soft text-success"
                          : undefined
                      }
                    >
                      {approved ? "Aprovado" : "Reprovado"}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
