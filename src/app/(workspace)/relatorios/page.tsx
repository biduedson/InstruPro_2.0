import type { Metadata } from "next";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { getCalibrationHistory } from "../calibracoes/_lib/calibration-data";
import { getUserProfile } from "@/lib/profile";
import { buildReportDefinitions } from "./_lib/report-model";
import { ReportCard } from "./_components/report-card";

export const metadata: Metadata = {
  title: "Relatórios | InstruPro 2.0",
  description: "Relatórios técnicos e exportação para Excel e PDF.",
};

export default async function RelatoriosPage() {
  const [instrumentResult, historyResult, profile] = await Promise.all([
    getInstruments(),
    getCalibrationHistory(),
    getUserProfile(),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const context = {
    company: profile?.company || "InstruPro 2.0",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };
  const reports = buildReportDefinitions(instrumentResult.instruments, historyResult.calibrations, today);

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">INSTRUPRO 2.0</p>
          <h1>Relatórios e histórico</h1>
          <p className="dashboard-subtitle">Visões consolidadas e arquivos preparados a partir dos dados autorizados do workspace.</p>
        </div>
      </div>
      {(instrumentResult.errorMessage || historyResult.errorMessage) && (
        <div className="dashboard-empty" role="alert">{instrumentResult.errorMessage ?? historyResult.errorMessage}</div>
      )}
      <div className="grid gap-4">
        {reports.map((report) => <ReportCard key={report.filename} report={report} context={context} />)}
      </div>
    </div>
  );
}
