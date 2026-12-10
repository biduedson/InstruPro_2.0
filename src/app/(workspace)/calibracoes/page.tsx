import type { Metadata } from "next";
import { getUserProfile } from "@/lib/profile";
import { buildReportDefinitions } from "../relatorios/_lib/report-model";
import { CalibrationWorkspace } from "./_components/calibration-workspace";
import { getCalibrationHistory } from "./_lib/calibration-data";
import { getInstruments } from "../instrumentos/_lib/instrument-data";

export const metadata: Metadata = {
  title: "Calibrações | CalibSys",
  description: "Registro e histórico de calibrações de instrumentos.",
};

type Props = {
  searchParams: Promise<{ tag?: string }>;
};

export default async function CalibracoesPage({ searchParams }: Props) {
  const params = await searchParams;
  const [instrumentResult, historyResult, profile] = await Promise.all([
    getInstruments(),
    getCalibrationHistory(),
    getUserProfile(),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const calibrationReport = buildReportDefinitions([], historyResult.calibrations, today)[1];
  const exportContext = {
    company: profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };

  return (
    <CalibrationWorkspace
      instruments={instrumentResult.instruments}
      calibrations={historyResult.calibrations}
      today={today}
      initialTag={params.tag ?? ""}
      loadError={instrumentResult.errorMessage ?? historyResult.errorMessage}
      calibrationReport={calibrationReport}
      exportContext={exportContext}
    />
  );
}
