import type { MeasurementFilePreview } from "../_lib/measurement-file-preview";

type Props = { preview: MeasurementFilePreview };
const number = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 15 });

export function CalibrationMeasurementFileResults({ preview }: Props) {
  if (preview.errors.length) return (
    <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-danger">
      {preview.errors.map((error, index) => <li key={index}>{error}</li>)}
    </ul>
  );

  const valid = preview.rows.filter((row) => row.issues.length === 0).length;
  return (
    <div className="space-y-2">
      <p role="status" className="text-sm">{valid} medições compatíveis · {preview.rows.length - valid} com pendências</p>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table" aria-label="Prévia das medições do arquivo">
            <thead>
              <tr><th scope="col">Linha</th><th scope="col">Destino</th><th scope="col">Indicação</th><th scope="col">Captura</th><th scope="col">Validação</th></tr>
            </thead>
            <tbody>
              {preview.rows.map(({ line, index, reading, issues }) => (
                <tr key={line}>
                  <td>{line}</td>
                  <td>
                    {index === null || !reading ? "—" : <>
                      <span>{reading.phase} · {reading.cycle}</span>
                      <span className="block text-muted-foreground">
                        {reading.point_index === null
                          ? "Referência " + (reading.reference === null ? "—" : number.format(reading.reference))
                          : "Ponto " + reading.point_index + " · repetição " + reading.repetition}
                      </span>
                    </>}
                  </td>
                  <td>{reading ? number.format(reading.indicated) + " " + reading.unit : "—"}</td>
                  <td>{reading ? <time dateTime={reading.captured_at}>{reading.captured_at}</time> : "—"}</td>
                  <td>{issues.length
                    ? <ul className="list-disc space-y-1 pl-4 text-danger">{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
                    : <span className="dashboard-status dashboard-status-success">Compatível</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
