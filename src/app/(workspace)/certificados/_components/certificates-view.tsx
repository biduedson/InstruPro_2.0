"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";
import { parseCertificate } from "../_lib/certificate-data";
import { CertificateList } from "./certificate-list";
import { CertificateDocument } from "./certificate-document";
import { CertificateEmpty } from "./certificate-empty";

type Props = {
  calibrations: CalibrationRecord[];
  selectedId: string;
  workspaceUnitId?: string;
  errorMessage: string | null;
};

export function CertificatesView({ calibrations, selectedId, workspaceUnitId, errorMessage }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? selectedId;
  const certificates = calibrations.flatMap((record) => {
    const parsed = parseCertificate(record);
    return parsed ? [parsed] : [];
  });
  const certificate = certificates.find((item) => item.id === id);

  function select(nextId: string) {
    const query = new URLSearchParams();
    if (nextId) query.set("id", nextId);
    if (workspaceUnitId) query.set("unidade", workspaceUnitId);
    router.push(query.size ? "/certificados?" + query.toString() : "/certificados");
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

      <div className="filterbar no-print certificate-selector-row">
        <select
          aria-label="Selecionar certificado"
          value={id}
          onChange={(event) => select(event.target.value)}
          className="certificate-select w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Selecione um certificado</option>
          {certificates.map((item) => (
            <option key={item.id} value={item.id}>
              {item.certificate_number} · {item.snapshot.tag}
            </option>
          ))}
        </select>
        {certificate && (
          <Button type="button" variant="ghost" onClick={() => select("")}>
            <ArrowLeft aria-hidden="true" />
            Todos os certificados
          </Button>
        )}
      </div>

      {certificate && <CertificateDocument certificate={certificate} />}
      {!certificate && certificates.length > 0 && (
        <CertificateList certificates={certificates} onSelect={select} />
      )}
      {!certificate && certificates.length === 0 && !errorMessage && <CertificateEmpty workspaceUnitId={workspaceUnitId} />}
    </div>
  );
}
