import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ReferenceImpactReview } from "./reference-impact-review";
import { invalidateReferenceCertificate } from "../_actions/reference-standard-actions";
import type { ReferenceCertificate } from "../_lib/reference-standard-schema";
import { RecordForm } from "@/components/shared/record-form";

const formatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});

type Props = {
  certificate: ReferenceCertificate;
  standardId: string;
  isAdministrator: boolean;
};

export function ReferenceCertificateReview({ certificate, standardId, isAdministrator }: Props) {
  const { invalidation, affected_calibrations: affected } = certificate;
  if (invalidation) {
    return (
      <Card size="sm" className="mt-3"><CardContent className="space-y-2">
        <Badge variant="destructive">Revisão invalidada</Badge>
        <p>{formatter.format(new Date(invalidation.invalidated_at))} · Conta {invalidation.invalidated_by}</p>
        <p className="whitespace-pre-wrap break-words">{invalidation.reason}</p>
        <h4 className="font-medium">Calibrações afetadas</h4>
        {affected.length === 0 ? <p>Nenhuma calibração vinculada.</p> : (
          <ul className="space-y-1">
            {affected.map((item) => (
              <ReferenceImpactReview key={item.id} calibration={item} standardId={standardId}
                certificateId={certificate.id} canConclude={isAdministrator} />
            ))}
          </ul>
        )}
      </CardContent></Card>
    );
  }
  if (!isAdministrator) return null;
  return (
    <Card size="sm" className="mt-3"><CardContent><details>
      <summary className="cursor-pointer font-medium">Invalidar revisão</summary>
      <p className="my-2 text-muted-foreground">Bloqueia novas utilizações e lista as calibrações já vinculadas.</p>
      <RecordForm idPrefix={`invalidate-${certificate.id}`} submitLabel="Confirmar invalidação"
        fields={[{ name: "reason", label: "Motivo da invalidação", type: "textarea", maxLength: 1000 }]}
        action={invalidateReferenceCertificate.bind(null, standardId, certificate.id)} />
    </details></CardContent></Card>
  );
}
