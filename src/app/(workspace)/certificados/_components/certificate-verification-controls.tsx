import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { changeCertificateVerification } from "../_actions/certificate-verification";
import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";

type Props = { id: string; unitId?: string; revision: number; canManage: boolean;
  link: CertificateVerificationLink | null; failed: boolean };

export function CertificateVerificationControls({ id, unitId, revision, canManage, link, failed }: Props) {
  if (failed) return <p role="alert" className="no-print text-sm">Não foi possível consultar o link público desta revisão.</p>;
  if (!canManage && !link) return null;
  return (
    <section className="dashboard-panel space-y-3 no-print">
      <h2 className="font-semibold">Consulta de autenticidade · revisão {revision}</h2>
      {link ? <div className="space-y-2">
        <label className="grid gap-1 text-sm">Link público desta revisão
          <input readOnly value={link.url} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </label>
        <Button variant="outline" render={<a href={link.url} target="_blank" rel="noreferrer" />}>
          <ExternalLink aria-hidden="true" /> Abrir consulta pública
        </Button>
      </div> : <p className="text-sm text-muted-foreground">A consulta será liberada para quem tiver o link desta revisão.</p>}
      {canManage && <details className="rounded-md border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold">{link ? "Revogar link" : "Gerar link de verificação"}</summary>
        <div className="mt-3"><RecordForm key={link?.code ?? "private"} fields={[]} idPrefix="verify-certificate"
          action={changeCertificateVerification.bind(null, { id, unitId: unitId ?? null, revision, publish: !link, token: link?.code ?? null })}
          submitLabel={link ? "Revogar link atual" : "Publicar consulta"}>
          {link ? <p className="text-sm">O link impresso nos documentos deixará de funcionar.</p>
            : <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="confirm_public" required className="mt-1" />
              Autorizo a consulta pública do número, revisão, data de assinatura, situação e SHA-256.
            </label>}
        </RecordForm></div>
      </details>}
    </section>
  );
}
