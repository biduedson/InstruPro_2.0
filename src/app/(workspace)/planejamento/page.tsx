import type { Metadata } from "next";
import Link from "next/link";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { formatDateLabel, getCalibrationStatus } from "@/types/calibration";

export const metadata: Metadata = {
  title: "Planejamento | InstruPro 2.0",
  description: "Planejamento e acompanhamento dos vencimentos de calibração.",
};

export default async function PlanejamentoPage() {
  const { instruments, errorMessage } = await getInstruments();
  const today = new Date().toISOString().slice(0, 10);
  const sorted = [...instruments]
    .filter((item) => item.next_calibration)
    .sort((left, right) => (left.next_calibration ?? "").localeCompare(right.next_calibration ?? ""));

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">INSTRUPRO 2.0</p>
          <h1>Planejamento</h1>
          <p className="dashboard-subtitle">Próximas calibrações em ordem de vencimento.</p>
        </div>
      </div>
      {errorMessage ? (
        <div className="dashboard-empty" role="alert">{errorMessage}</div>
      ) : sorted.length === 0 ? (
        <div className="dashboard-empty">Nenhuma calibração programada.</div>
      ) : (
        <section className="dashboard-table-section">
          <div className="dashboard-panel-head">
            <h2>Agenda de vencimentos <span className="dashboard-count">{sorted.length} instrumentos</span></h2>
          </div>
          <div className="dashboard-table-frame">
            <div className="dashboard-table-scroll">
              <table className="dashboard-table">
                <thead><tr><th>Instrumento</th><th>Área</th><th>Próximo vencimento</th><th>Situação</th><th>Ação</th></tr></thead>
                <tbody>
                  {sorted.map((instrument) => {
                    const status = getCalibrationStatus(instrument, today);
                    const statusClass = status === "Em dia" ? "dashboard-status-success" : status === "Próximo do vencimento" ? "dashboard-status-warning" : "dashboard-status-danger";
                    return (
                      <tr key={instrument.id}>
                        <td><Link href={`/instrumentos/${instrument.id}`} className="dashboard-tag">{instrument.tag}</Link><div className="dashboard-instrument-desc">{instrument.description}</div></td>
                        <td>{instrument.area}</td>
                        <td>{formatDateLabel(instrument.next_calibration)}</td>
                        <td><span className={`dashboard-status ${statusClass}`}>{status}</span></td>
                        <td><Link href={`/calibracoes?tag=${encodeURIComponent(instrument.tag)}`} className="dashboard-inline-link">Calibrar</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="dashboard-table-foot"><span>Ordenado por data de vencimento</span><span>{sorted.length} resultados</span></div>
          </div>
        </section>
      )}
    </div>
  );
}
