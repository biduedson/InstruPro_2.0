import Link from "next/link";
import { ArrowUpRight, Gauge, Pencil } from "lucide-react";
import { formatDateLabel, getCalibrationStatus, type Instrument } from "@/types/calibration";
import { Button } from "@/components/ui/button";
import { DeleteInstrumentButton } from "./delete-instrument-button";

const statusClasses = {
  "Em dia": "dashboard-status-success",
  "Próximo do vencimento": "dashboard-status-warning",
  Vencido: "dashboard-status-danger",
  "Sem calibração": "dashboard-status-neutral",
  Reprovado: "dashboard-status-danger",
} as const;

export function InstrumentList({ instruments }: { instruments: Instrument[] }) {
  return (
    <section className="dashboard-table-section">
      <div className="dashboard-panel-head">
        <h2>
          Inventário de instrumentos <span className="dashboard-count">{instruments.length} registros</span>
        </h2>
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Instrumento</th>
                <th>Variável / faixa</th>
                <th>Localização</th>
                <th>Calibração</th>
                <th>Próximo vencimento</th>
                <th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {instruments.map((instrument) => {
                const status = getCalibrationStatus(instrument, new Date().toISOString().slice(0, 10));
                return (
                  <tr key={instrument.id}>
                    <td>
                      <Link href={`/instrumentos/${instrument.id}`} className="dashboard-tag">
                        {instrument.tag}
                      </Link>
                      <div className="dashboard-instrument-desc">{instrument.description}</div>
                    </td>
                    <td>
                      <span className="dashboard-variable"><Gauge size={12} aria-hidden="true" />{instrument.variable}</span>
                      <div className="dashboard-instrument-desc">{instrument.range_min} – {instrument.range_max} {instrument.unit}</div>
                    </td>
                    <td>
                      {instrument.location || "—"}
                      <div className="dashboard-instrument-desc">{instrument.area}</div>
                    </td>
                    <td>
                      <span className={`dashboard-status ${statusClasses[status]}`}>{status}</span>
                      {instrument.last_result && <div className="dashboard-instrument-desc">{instrument.last_result}</div>}
                    </td>
                    <td>{formatDateLabel(instrument.next_calibration)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Button
                          render={<Link href={`/instrumentos/${instrument.id}`} />}
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Ver instrumento ${instrument.tag}`}
                        ><ArrowUpRight size={14} aria-hidden="true" /></Button>
                        <Button
                          render={<Link href={`/instrumentos/${instrument.id}/editar`} />}
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Editar instrumento ${instrument.tag}`}
                        ><Pencil size={14} aria-hidden="true" /></Button>
                        <DeleteInstrumentButton id={instrument.id} tag={instrument.tag} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!instruments.length && (
            <div className="dashboard-empty">
              Nenhum instrumento encontrado. Ajuste a busca ou cadastre um novo.
            </div>
          )}
        </div>
        <div className="dashboard-table-foot">
          <span>Instrumentos ordenados por tag</span>
          <span>{instruments.length} resultados</span>
        </div>
      </div>
    </section>
  );
}
