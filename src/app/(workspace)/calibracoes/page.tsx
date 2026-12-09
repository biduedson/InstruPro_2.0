import type { Metadata } from "next";
import { CalibrationWorkspace } from "./_components/calibration-workspace";
import { getCalibrationHistory } from "./_lib/calibration-data";
import { getInstruments } from "../instrumentos/_lib/instrument-data";

export const metadata: Metadata = {
  title: "Calibrações | InstruPro 2.0",
  description: "Registro e histórico de calibrações de instrumentos.",
};

type Props = {
  searchParams: Promise<{ tag?: string }>;
};

export default async function CalibracoesPage({ searchParams }: Props) {
  const params = await searchParams;
  const [instrumentResult, historyResult] = await Promise.all([
    getInstruments(),
    getCalibrationHistory(),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <CalibrationWorkspace
      instruments={instrumentResult.instruments}
      calibrations={historyResult.calibrations}
      today={today}
      initialTag={params.tag ?? ""}
      loadError={instrumentResult.errorMessage ?? historyResult.errorMessage}
    />
  );
}
