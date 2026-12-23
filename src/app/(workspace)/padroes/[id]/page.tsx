import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { formatDateLabel } from "@/types/calibration";
import { getOperationalDate } from "@/lib/operational-date";
import { getWorkspaceContentContext, type WorkspaceScopeQuery } from "@/lib/workspace-content-context";
import { workspaceHref } from "@/lib/workspace-modules";
import { ReferenceCertificatePdfForm } from "../_components/reference-certificate-pdf-form";
import { ReferenceCertificateReview } from "../_components/reference-certificate-review";
import { ReferenceCertificateForm } from "../_components/reference-certificate-form";
import { ReferenceStandardForm } from "../_components/reference-standard-form";
import { getReferenceCertificates, getReferenceStandard } from "../_lib/reference-standard-data";

export const metadata: Metadata = { title: "Ficha do padrão | CalibSys" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<WorkspaceScopeQuery> };

export default async function ReferenceStandardPage({ params, searchParams }: Props) {
  const { id } = await params;
  const standard = await getReferenceStandard(id);
  if (!standard) notFound();
  const [certificates, { scope, canEdit, canAdminister }] = await Promise.all([
    getReferenceCertificates(id), searchParams.then(getWorkspaceContentContext),
  ]);
  const today = getOperationalDate();

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div><h1>{standard.code}</h1><p className="dashboard-subtitle">{standard.description}</p></div>
        <Button variant="outline" render={<Link href={workspaceHref("/padroes", scope)} />}><ArrowLeft aria-hidden="true" /> Voltar aos padrões</Button>
      </div>
      {canEdit && <Card>
        <CardHeader><CardTitle><h2 className="font-semibold">Dados do padrão</h2></CardTitle></CardHeader>
        <CardContent><ReferenceStandardForm standard={standard} /></CardContent>
      </Card>}
      <Card>
        <CardHeader><CardTitle><h2 className="font-semibold">Revisões de certificados</h2></CardTitle></CardHeader>
        <CardContent>
        {certificates === null && <Alert variant="destructive"><AlertDescription>Não foi possível consultar os certificados.</AlertDescription></Alert>}
        {certificates?.length === 0 && <p>Nenhum certificado registrado.</p>}
        {!!certificates?.length && (
          <ul className="space-y-3">
            {certificates.map((certificate) => (
              <li key={certificate.id} className="space-y-2 rounded-md border border-border p-3 text-sm">
                <h3 className="font-semibold">{certificate.certificate_number} · Revisão {certificate.revision}</h3>
                <p>{certificate.issuer} · {formatDateLabel(certificate.issued_on)} a {formatDateLabel(certificate.valid_until)}</p>
                {!certificate.invalidation && <Badge variant={today > certificate.valid_until ? "destructive" : "secondary"}>{today < certificate.issued_on ? "Emissão futura" : today > certificate.valid_until ? "Vencido" : "No período de validade"}</Badge>}
                <p>{certificate.quantity} · {certificate.range_min} a {certificate.range_max} {certificate.unit} · Incerteza: {certificate.uncertainty} {certificate.unit}</p>
                <p className="whitespace-pre-wrap break-words">Escopo: {certificate.scope}</p>
                {certificate.results && <p className="whitespace-pre-wrap break-words">Resultados: {certificate.results}</p>}
                <p className="whitespace-pre-wrap break-words">Rastreabilidade: {certificate.traceability}</p>
                {certificate.document_url && (
                  <Button nativeButton={false} role="link" variant="link" size="sm" className="px-0" render={<a href={certificate.document_url} target="_blank" rel="noreferrer" />}>
                    Abrir link externo do certificado
                  </Button>
                )}
                {certificate.pdf ? (
                  <Button nativeButton={false} role="link" variant="link" size="sm" className="flex w-fit px-0" render={<a href={`/padroes/certificados/${certificate.id}/pdf`} />}>Baixar PDF anexado</Button>
                ) : canEdit && <ReferenceCertificatePdfForm certificateId={certificate.id} standardId={id} />}
                {canEdit && <ReferenceCertificateReview certificate={certificate} standardId={id} isAdministrator={canAdminister} />}
              </li>
            ))}
          </ul>
        )}
        </CardContent>
      </Card>
      {canEdit && <Card>
        <CardHeader><CardTitle><h2 className="font-semibold">Registrar certificado ou nova revisão</h2></CardTitle></CardHeader>
        <CardContent><ReferenceCertificateForm standard={standard} /></CardContent>
      </Card>}
    </div>
  );
}
