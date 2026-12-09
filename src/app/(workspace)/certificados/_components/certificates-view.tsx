"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";
import { parseCertificate } from "../_lib/certificate-data";
import { CertificateSelector } from "./certificate-selector";
import { CertificateList } from "./certificate-list";
import { CertificateDocument } from "./certificate-document";
import { CertificateEmpty } from "./certificate-empty";

type Props = {
  calibrations: CalibrationRecord[];
  selectedId: string;
  errorMessage: string | null;
};

export function CertificatesView({ calibrations, selectedId, errorMessage }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? selectedId;
  const certificates = calibrations.flatMap((record) => {
    const parsed = parseCertificate(record);
    return parsed ? [parsed] : [];
  });
  const certificate = certificates.find((item) => item.id === id);

  function select(nextId: string) {
    router.push(nextId ? `/certificados?id=${encodeURIComponent(nextId)}` : "/certificados");
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Certificados de calibração</h1>
          <p className="dashboard-subtitle">Documentação técnica, rastreabilidade e resultados consolidados.</p>
        </div>
        {certificate && (
          <Button type="button" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            Exportar PDF
          </Button>
        )}
      </div>

      {errorMessage && <div className="dashboard-empty" role="alert">{errorMessage}</div>}

      <CertificateSelector certificates={certificates} selectedId={id} onSelect={select} />

      {certificate && <CertificateDocument certificate={certificate} />}
      {!certificate && certificates.length > 0 && (
        <CertificateList certificates={certificates} onSelect={select} />
      )}
      {!certificate && certificates.length === 0 && !errorMessage && <CertificateEmpty />}
    </div>
  );
}
