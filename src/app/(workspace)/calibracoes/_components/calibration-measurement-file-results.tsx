import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import type { MeasurementFilePreview } from "../_lib/measurement-file-preview";

type Props = { preview: MeasurementFilePreview };
const number = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 15 });

export function CalibrationMeasurementFileResults({ preview }: Props) {
  if (preview.errors.length)
    return (
      <Alert variant="destructive">
        <AlertDescription>
          <ul className="list-disc space-y-1 pl-5">
            {preview.errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
    );

  const valid = preview.rows.filter((row) => row.issues.length === 0).length;
  return (
    <div className="space-y-2">
      <p role="status" className="text-sm">
        {valid} medições compatíveis · {preview.rows.length - valid} com
        pendências
      </p>
      <Table className="border-y" aria-label="Prévia das medições do arquivo">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Linha</TableHead>
            <TableHead scope="col">Destino</TableHead>
            <TableHead scope="col">Indicação</TableHead>
            <TableHead scope="col">Captura</TableHead>
            <TableHead scope="col">Validação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {preview.rows.map(({ line, index, reading, issues }) => (
            <TableRow key={line}>
              <TableCell>{line}</TableCell>
              <TableCell>
                {index === null || !reading ? (
                  "—"
                ) : (
                  <>
                    <span>
                      {reading.phase} · {reading.cycle}
                    </span>
                    <span className="block text-muted-foreground">
                      {reading.point_index === null
                        ? "Referência " +
                          (reading.reference === null
                            ? "—"
                            : number.format(reading.reference))
                        : "Ponto " +
                          reading.point_index +
                          " · repetição " +
                          reading.repetition}
                    </span>
                  </>
                )}
              </TableCell>
              <TableCell>
                {reading
                  ? number.format(reading.indicated) + " " + reading.unit
                  : "—"}
              </TableCell>
              <TableCell>
                {reading ? (
                  <time dateTime={reading.captured_at}>
                    {reading.captured_at}
                  </time>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell>
                {issues.length ? (
                  <ul className="list-disc space-y-1 pl-4 text-danger">
                    {issues.map((issue, index) => (
                      <li key={index}>{issue}</li>
                    ))}
                  </ul>
                ) : (
                  <Badge
                    variant="outline"
                    className="border-success/30 bg-success-soft text-success"
                  >
                    Compatível
                  </Badge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
