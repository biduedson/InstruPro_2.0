import Link from "next/link";
import { z } from "zod";
import { FileCheck2, History } from "lucide-react";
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
    <section className="dashboard-table-section">
      <div className="dashboard-panel-head">
        <h2 className="flex items-center gap-2"><History size={16} className="text-primary" aria-hidden="true" />Histórico de calibrações <span className="dashboard-count">{calibrations.length} registros</span></h2>
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead><tr><th>Certificado</th><th>Instrumento</th><th>Data</th><th>Executante</th><th>Erro máximo (% span)</th><th>Resultado</th><th><span className="sr-only">Certificado</span></th></tr></thead>
            <tbody>
              {calibrations.map((calibration) => {
                const snapshot = getSnapshot(calibration.snapshot);
                const approved = calibration.result === "Aprovado";
                return (
                  <tr key={calibration.id}>
                    <td>
                      <details>
                        <summary className="cursor-pointer font-mono text-xs text-primary">{calibration.certificate_number}</summary>
                        <div className="min-w-[240px] py-2 text-xs text-muted-foreground">
                          <p>Faixa registrada: {snapshot ? `${snapshot.range_min} a ${snapshot.range_max} ${snapshot.unit}` : "indisponível"}</p>
                          <p>Tolerância registrada: {snapshot ? `${snapshot.tolerance}%` : "indisponível"}</p>
                          <p>Instrumento à época: {snapshot ? `${snapshot.tag} · ${snapshot.description}` : "indisponível"}</p>
                          {calibration.procedure_snapshot && <p>Revisão executada · {calibration.procedure}</p>}
                          <p>Pontos registrados: {Array.isArray(calibration.points) ? calibration.points.length : 0}</p>
                        </div>
                      </details>
                    </td>
                    <td>{snapshot?.tag ?? tags.get(calibration.instrument_id) ?? "—"}</td>
                    <td>{formatDateLabel(calibration.execution_date)}</td>
                    <td>{calibration.technician}</td>
                    <td>{calibration.max_error.toFixed(3)}%</td>
                    <td><span className={`dashboard-status ${approved ? "dashboard-status-success" : "dashboard-status-danger"}`}>{calibration.result}</span></td>
                    <td>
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
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!calibrations.length && <div className="dashboard-empty">Nenhuma calibração registrada.</div>}
        </div>
        <div className="dashboard-table-foot"><span>Decisão calculada e persistida pelo trigger do banco</span><span>Registros imutáveis</span></div>
      </div>
    </section>
  );
}
