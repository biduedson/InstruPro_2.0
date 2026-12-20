import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatReadingOrigin } from "../../calibracoes/_lib/calibration-reading-origin";
import {
  guardPercent,
  type Certificate,
  type CertificatePoint,
} from "../_lib/certificate-data";
import { certificateNumber as number } from "../_lib/certificate-metrics";
import {
  getHysteresis,
  getWorstReading,
  type MeasurementRow,
} from "../_lib/certificate-measurements";

type Props = {
  certificate: Certificate;
  phase: CertificatePoint["phase"];
  rows: MeasurementRow[];
};

export function CertificateCycleTable({ certificate, phase, rows }: Props) {
  const snapshot = certificate.snapshot;
  const span = snapshot.range_max - snapshot.range_min;
  const worst = getWorstReading(rows, snapshot);
  if (!rows.length) return null;

  function reading(point?: CertificatePoint) {
    if (!point)
      return (
        <>
          <TableCell>—</TableCell>
          <TableCell>—</TableCell>
          <TableCell>—</TableCell>
        </>
      );
    const guarded = guardPercent(point, snapshot);
    return (
      <>
        <TableCell>
          {number(point.indicated)}
          {point.indication_origin && (
            <small className="block">
              {formatReadingOrigin(point.indication_origin)}
            </small>
          )}
        </TableCell>
        <TableCell>{number(point.indicated - point.reference)}</TableCell>
        <TableCell
          data-worst={
            guarded > 0 && Math.abs(guarded - worst) < 1e-10 ? "" : undefined
          }
        >
          {number(guarded)}
          <small className="block">
            U {number(point.uncertainty)} {snapshot.unit}
          </small>
        </TableCell>
      </>
    );
  }

  return (
    <section className="certificate-table">
      <h3 className="certificate-table-heading">
        Medições registradas · {phase}
      </h3>
      <Table aria-label={`Medições registradas · ${phase}`}>
        <TableHeader>
          <TableRow>
            <TableHead rowSpan={2}>Referência ({snapshot.unit})</TableHead>
            <TableHead colSpan={3} scope="colgroup">
              Ascendente
            </TableHead>
            <TableHead colSpan={3} scope="colgroup">
              Descendente
            </TableHead>
            <TableHead rowSpan={2}>Histerese (% da faixa)</TableHead>
            <TableHead rowSpan={2}>Resultado</TableHead>
          </TableRow>
          <TableRow>
            {["asc", "desc"].map((side) => (
              <ReadingHeadings key={side} unit={snapshot.unit} />
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => {
            const hysteresis = getHysteresis(row, span);
            const readings = [row.ascending, row.descending].filter(
              (point) => point !== undefined,
            );
            const approved = readings.every(
              (point) => guardPercent(point, snapshot) <= snapshot.tolerance,
            );
            return (
              <TableRow key={index}>
                <TableCell>
                  {number(row.reference)}
                  {span > 0 && (
                    <small className="block">
                      {number(
                        ((row.reference - snapshot.range_min) * 100) / span,
                      )}
                      % da faixa
                    </small>
                  )}
                  {row.repetition !== undefined && (
                    <small className="block">Repetição {row.repetition}</small>
                  )}
                </TableCell>
                {reading(row.ascending)}
                {reading(row.descending)}
                <TableCell>
                  {hysteresis === null ? "—" : number(hysteresis)}
                </TableCell>
                <TableCell data-conforming={approved}>
                  {approved ? "Conforme" : "Não conforme"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="certificate-note">
        Erro = indicação − referência. U = incerteza expandida. Histerese =
        diferença absoluta entre as leituras ascendente e descendente.
      </p>
    </section>
  );
}

function ReadingHeadings({ unit }: { unit: string }) {
  return (
    <>
      <TableHead>Indicação ({unit})</TableHead>
      <TableHead>Erro ({unit})</TableHead>
      <TableHead>|erro| + U (% da faixa)</TableHead>
    </>
  );
}
