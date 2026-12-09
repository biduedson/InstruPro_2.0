import type { Metadata } from "next";
import Image from "next/image";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { getCalibrationHistory } from "../calibracoes/_lib/calibration-data";
import { getUserProfile } from "@/lib/profile";
import { buildReportDefinitions } from "./_lib/report-model";
import { ReportCard } from "./_components/report-card";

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
  const today = new Date().toISOString().slice(0, 10);
  const context = {
    company: profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };
  const reports = buildReportDefinitions(instrumentResult.instruments, historyResult.calibrations, today);

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div className="flex items-center gap-4">
          <span className="block w-40 rounded-lg bg-white px-2.5 py-1.5 shadow-sm max-md:hidden">
            <Image src="/logo-calibsys.png" alt="CalibSys" width={2086} height={754} className="h-auto w-full" />
          </span>
          <div>
            <p className="dashboard-eyebrow">CALIBSYS</p>
            <h1>Relatórios e histórico</h1>
            <p className="dashboard-subtitle">Visões consolidadas e arquivos preparados a partir dos dados autorizados do workspace.</p>
          </div>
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
