import { notFound } from "next/navigation";
import { z } from "zod";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import type { Metadata } from "next";
import { getCalibrationHistory } from "../calibracoes/_lib/calibration-data";
import { CertificatesView } from "./_components/certificates-view";

export const metadata: Metadata = {
  title: "Certificados | CalibSys",
  description: "Certificados de calibração com rastreabilidade e resultados.",
};

type SearchParams = {
  id?: string;
  unidade?: string;
};

type Props = {
  searchParams: Promise<SearchParams>;
};

export default async function CertificadosPage({ searchParams }: Props) {
  const params = await searchParams;
  const parsed = z.uuid().safeParse(params.unidade);
  if (params.unidade !== undefined && (!parsed.success ||
    !(await getInstrumentScopes())?.some((scope) => scope.id === parsed.data))) notFound();
  const workspaceUnitId = parsed.success ? parsed.data : undefined;
  const { calibrations, errorMessage } = await getCalibrationHistory(workspaceUnitId);

  return (
    <CertificatesView workspaceUnitId={workspaceUnitId} calibrations={calibrations} selectedId={params.id ?? ""} errorMessage={errorMessage} />
  );
}
