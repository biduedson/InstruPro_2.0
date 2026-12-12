import { getOperationalDate } from "@/lib/operational-date";
import type { Metadata } from "next";
import { Ban, CalendarDays, ChartNoAxesCombined, FileCheck2, Gauge, TriangleAlert } from "lucide-react";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { getCalibrationHistory } from "../calibracoes/_lib/calibration-data";
import { getUserProfile } from "@/lib/profile";
import { buildReportDefinitions } from "./_lib/report-model";
import { formatDateLabel } from "@/types/calibration";
import { ReportCard } from "./_components/report-card";
import { ReportPrintButton } from "./_components/report-print-button";

export const metadata: Metadata = {
  title: "Relatórios | CalibSys",
  description: "Relatórios técnicos e exportação para Excel e PDF.",
};

export default async function RelatoriosPage() {
  const [instrumentResult, historyResult, profile] = await Promise.all([
    getInstruments(),
    getCalibrationHistory(),
    getUserProfile(),
  ]);
  const today = getOperationalDate();
  const context = {
    company: profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };
  const reports = buildReportDefinitions(instrumentResult.instruments, historyResult.calibrations, today);
  const icons = [Gauge, FileCheck2, TriangleAlert, Ban, CalendarDays, ChartNoAxesCombined];
  const shortDescriptions: Record<string, string> = {
    "inventario-instrumentos": "Cadastro técnico completo das quatro variáveis de processo.",
    "calibracoes-realizadas": "Execuções, responsáveis e resultados de avaliação.",
    "calibracoes-vencidas": "Instrumentos com vencimento anterior à data atual.",
    "instrumentos-reprovados": "Instrumentos que exigem ajuste e nova avaliação.",
    "planejamento-calibracoes": "Próximas calibrações em ordem de vencimento.",
    "indicadores-mensais": "Volume de execuções e resultados consolidados por mês.",
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading reports-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Relatórios e histórico</h1>
          <p className="dashboard-subtitle">Informações consolidadas para decisões mais precisas.</p>
        </div>
        <div className="dashboard-heading-actions no-print">
          <ReportPrintButton />
        </div>
      </div>

      {(instrumentResult.errorMessage || historyResult.errorMessage) && (
        <div className="dashboard-empty" role="alert">
          {instrumentResult.errorMessage ?? historyResult.errorMessage}
        </div>
      )}

      <section className="report-overview-grid no-print" aria-label="Tipos de relatório">
        {reports.map((report, index) => (
          <ReportCard
            key={report.filename}
            report={{ ...report, description: shortDescriptions[report.filename] ?? report.description }}
            context={context}
            icon={icons[index] ?? Gauge}
          />
        ))}
      </section>

      <section className="reports-history-section" aria-label="Histórico de execuções">
        <h2>Histórico de execuções · {historyResult.calibrations.length} registros</h2>
        <div className="dashboard-table-frame">
          <div className="dashboard-table-scroll">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Certificado</th>
                  <th>TAG / KKS</th>
                  <th>Variável</th>
                  <th>Data</th>
                  <th>Responsável</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {historyResult.calibrations.map((calibration) => {
                  const snapshot = isSnapshot(calibration.snapshot) ? calibration.snapshot : null;
                  return (
                    <tr key={calibration.id}>
                      <td className="dashboard-tag">{calibration.certificate_number}</td>
                      <td>{snapshot?.tag ?? "—"}</td>
                      <td>{snapshot?.variable ?? "—"}</td>
                      <td>{formatDateLabel(calibration.execution_date)}</td>
                      <td>{calibration.technician}</td>
                      <td>
                        <span className={`dashboard-status ${calibration.result === "Aprovado" ? "dashboard-status-success" : "dashboard-status-danger"}`}>
                          {calibration.result}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {historyResult.calibrations.length === 0 && !historyResult.errorMessage && (
              <div className="dashboard-empty">Nenhuma calibração registrada.</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function isSnapshot(value: unknown): value is { tag: string; variable: string } {
  return typeof value === "object" && value !== null && "tag" in value && "variable" in value &&
    typeof (value as { tag: unknown }).tag === "string" &&
    typeof (value as { variable: unknown }).variable === "string";
}
