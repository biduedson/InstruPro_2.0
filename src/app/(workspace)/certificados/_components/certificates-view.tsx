"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import type { ReactNode } from "react";
import type { CertificateSignature } from "../_lib/certificate-edition";
import Link from "next/link";
import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuditedPrintButton } from "@/components/shared/audited-print-button";
import type { Certificate } from "../_lib/certificate-data";
import type { CertificateChoice } from "../_lib/certificate-access-data";
import { CertificateSelector } from "./certificate-selector";
import { CertificateList, type CertificateFilters } from "./certificate-list";
import { CertificateDocument } from "./certificate-document";
import { CertificateEmpty } from "./certificate-empty";

type Props = {
  certificates: CertificateChoice[];
  filters: CertificateFilters;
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

export function CertificatesView({
  certificates,
  filters,
  certificate,
  selectedId,
  workspaceUnitId,
  errorMessage,
  signature,
  scopeNavigation,
  revisionControls,
  verificationControls,
  verificationLink,
  substituted,
}: Props) {
  const router = useRouter();

  function select(nextId: string) {
    const query = new URLSearchParams();
    if (nextId) query.set("id", nextId);
    if (workspaceUnitId) query.set("unidade", workspaceUnitId);
    for (const [key, value] of Object.entries(filters)) {
      if (value) query.set(key, value);
    }
    router.push(
      query.size ? "/certificados?" + query.toString() : "/certificados",
    );
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>{certificate ? "Certificado de calibração" : "Certificados"}</h1>
          <p className="dashboard-subtitle">
            Localize certificados e consulte o resultado de cada calibração.
          </p>
        </div>
        <div className="dashboard-heading-actions no-print">
          <Button
            nativeButton={false}
            role="link"
            variant="outline"
            render={<Link href="/verificar-certificado" />}
          >
            <ShieldCheck aria-hidden="true" /> Verificar certificado
          </Button>
          {certificate && (
            <AuditedPrintButton
              label="Exportar PDF"
              target={{
                kind: "certificate",
                certificateId: certificate.id,
                unitId: workspaceUnitId,
                revision: signature?.revision,
              }}
            />
          )}
        </div>
      </div>

      {scopeNavigation}
      {errorMessage && (
        <Alert variant="destructive" className="no-print">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {(certificate || selectedId) && (
        <CertificateSelector
          certificates={certificates}
          selectedId={selectedId}
          hasCertificate={!!certificate}
          onSelect={select}
        />
      )}

      {revisionControls}
      {verificationControls}
      {certificate && (
        <CertificateDocument
          certificate={certificate}
          signature={signature}
          verificationLink={verificationLink}
          substituted={substituted}
        />
      )}
      {!certificate && certificates.length > 0 && (
        <CertificateList
          key={JSON.stringify(filters)}
          certificates={certificates}
          filters={filters}
          workspaceUnitId={workspaceUnitId}
          onSelect={select}
        />
      )}
      {!certificate && certificates.length === 0 && !errorMessage && (
        <CertificateEmpty workspaceUnitId={workspaceUnitId} />
      )}
    </div>
  );
}
