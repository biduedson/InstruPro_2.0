import type { Metadata } from "next";
import { getCalibrationHistory } from "../calibracoes/_lib/calibration-data";
import { CertificatesView } from "./_components/certificates-view";

export const metadata: Metadata = {
  title: "Certificados | InstruPro 2.0",
  description: "Certificados de calibração com rastreabilidade e resultados.",
};

type SearchParams = {
  id?: string;
};

type Props = {
  searchParams: Promise<SearchParams>;
};

export default async function CertificadosPage({ searchParams }: Props) {
  const params = await searchParams;
  const { calibrations, errorMessage } = await getCalibrationHistory();

  return (
    <CertificatesView calibrations={calibrations} selectedId={params.id ?? ""} errorMessage={errorMessage} />
  );
}
