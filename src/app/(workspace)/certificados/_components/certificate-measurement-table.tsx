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
    <div className="dashboard-table-frame">
      <div className="dashboard-table-scroll">
        <table className="dashboard-table">
          <thead><tr><th>Fase</th><th>Ciclo</th><th>Ponto (%)</th><th>Referência</th><th>Indicação</th><th>Origem da indicação</th><th>Erro</th><th>U</th><th>|erro| + U (% span)</th><th>Resultado do ponto</th></tr></thead>
          <tbody>
            {certificate.points.map((point, index) => {
              const guard = guardPercent(point, certificate.snapshot);
              const approved = guard <= certificate.snapshot.tolerance;
              const plannedPercent = point.point_index === undefined ? undefined : plannedPoints?.[point.point_index - 1];
              return (
                <tr key={`${certificate.id}-${index}`}>
                  <td>{point.phase}</td><td>{point.cycle}{point.repetition !== undefined && <><br />Repetição {point.repetition}</>}</td>
                  <td>{plannedPercent ?? Math.round(((point.reference - certificate.snapshot.range_min) / span) * 100)}%</td>
                  <td>{point.reference}</td><td>{point.indicated}</td><td>{formatReadingOrigin(point.indication_origin)}</td>
                  <td>{(point.indicated - point.reference).toFixed(4)}</td><td>{point.uncertainty}</td>
                  <td>{guard.toFixed(3)}</td>
                  <td><span className={`dashboard-status ${approved ? "dashboard-status-success" : "dashboard-status-danger"}`}>{approved ? "Aprovado" : "Reprovado"}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
