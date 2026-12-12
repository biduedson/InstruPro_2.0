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
      <div className="mt-3 space-y-2 rounded-md border border-border p-3">
        <p className="font-medium">Revisão invalidada</p>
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
      </div>
    );
  }
  if (!isAdministrator) return null;
  return (
    <details className="mt-3 rounded-md border border-border p-3">
      <summary className="cursor-pointer font-medium">Invalidar revisão</summary>
      <p className="my-2 text-muted-foreground">Bloqueia novas utilizações e lista as calibrações já vinculadas.</p>
      <RecordForm idPrefix={`invalidate-${certificate.id}`} submitLabel="Confirmar invalidação"
        fields={[{ name: "reason", label: "Motivo da invalidação", type: "textarea", maxLength: 1000 }]}
        action={invalidateReferenceCertificate.bind(null, standardId, certificate.id)} />
    </details>
  );
}
