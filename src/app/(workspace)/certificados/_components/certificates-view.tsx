"use client";

import type { ReactNode } from "react";
import type { CertificateSignature } from "../_lib/certificate-edition";
import Link from "next/link";
import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuditedPrintButton } from "@/components/shared/audited-print-button";
import type { Certificate } from "../_lib/certificate-data";
import type { CertificateChoice } from "../_lib/certificate-access-data";
import { CertificateList } from "./certificate-list";
import { CertificateDocument } from "./certificate-document";
import { CertificateEmpty } from "./certificate-empty";

type Props = {
  certificates: CertificateChoice[];
  certificate: Certificate | null;
  selectedId: string;
  workspaceUnitId?: string;
  errorMessage: string | null;
  signature: CertificateSignature | null;
  scopeNavigation: ReactNode;
  revisionControls: ReactNode;
  verificationControls: ReactNode;
  verificationLink: CertificateVerificationLink | null;
  substituted: boolean;
};

export function CertificatesView({ certificates, certificate, selectedId, workspaceUnitId, errorMessage, signature, scopeNavigation, revisionControls, verificationControls, verificationLink, substituted }: Props) {
  const router = useRouter();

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
        <div className="dashboard-heading-actions no-print">
          <Button variant="outline" render={<Link href="/verificar-certificado" />}>
            <ShieldCheck aria-hidden="true" /> Verificar certificado
          </Button>
          {certificate && <AuditedPrintButton label="Exportar PDF"
            target={{ kind: "certificate", certificateId: certificate.id, unitId: workspaceUnitId, revision: signature?.revision }} />}
        </div>
      </div>

      {scopeNavigation}
      {errorMessage && <div className="dashboard-empty" role="alert">{errorMessage}</div>}

      <div className="filterbar no-print certificate-selector-row">
        <select
          aria-label="Selecionar certificado"
          value={selectedId}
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

      {revisionControls}
      {verificationControls}
      {certificate && <CertificateDocument certificate={certificate} signature={signature}
        verificationLink={verificationLink} substituted={substituted} />}
      {!certificate && certificates.length > 0 && (
        <CertificateList certificates={certificates} onSelect={select} />
      )}
      {!certificate && certificates.length === 0 && !errorMessage && <CertificateEmpty workspaceUnitId={workspaceUnitId} />}
    </div>
  );
}
