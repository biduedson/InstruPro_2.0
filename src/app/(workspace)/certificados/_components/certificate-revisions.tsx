import Link from "next/link";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { signCertificate } from "../_actions/certificate-signing";

type Props = { id: string; unitId?: string; activeRevision: number; revisions: number[]; note: string; canSign: boolean };

export function CertificateRevisions({ id, unitId, activeRevision, revisions, note, canSign }: Props) {
  const latest = revisions[0] ?? 0;
  function revisionHref(revision: number): string {
    const params = new URLSearchParams({ id, revisao: String(revision) });
    if (unitId) params.set("unidade", unitId);
    return "/certificados?" + params;
  }

  return (
    <section className="dashboard-panel space-y-3 no-print" aria-labelledby="certificate-editions-title">
      <h2 id="certificate-editions-title" className="flex items-center gap-2 font-semibold"><History aria-hidden="true" size={18} /> Assinatura e revisões</h2>
      {latest > 0 ? <nav className="flex flex-wrap gap-2" aria-label="Revisões do certificado">
        {[...revisions, 0].map((revision) => <Button key={revision} variant={revision === activeRevision ? "secondary" : "outline"}
          size="sm" render={<Link href={revisionHref(revision)} aria-current={revision === activeRevision ? "page" : undefined} />}>
          {revision === 0 ? "Original da calibração" : "Revisão " + revision + (revision === latest ? " · atual" : " · substituída")}
        </Button>)}
      </nav> : <p className="text-sm text-muted-foreground">Ainda não há uma revisão assinada para esta calibração.</p>}
      {canSign && activeRevision === latest && <details className="rounded-md border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold">
          {latest ? "Preparar e assinar nova revisão" : "Assinar primeira revisão"}
        </summary>
        <div className="mt-3">
          <RecordForm action={signCertificate.bind(null, id, unitId ?? null, latest)} idPrefix="sign-certificate"
            submitLabel={latest ? "Assinar revisão " + (latest + 1) : "Assinar revisão 1"}
            fields={[
              { name: "reason", label: "Justificativa", type: "textarea", optional: latest === 0, maxLength: 1000 },
              { name: "note", label: "Nota complementar do certificado", type: "textarea", value: note, optional: true, maxLength: 2000 },
            ]}>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" name="confirm" required />
              Confirmo a assinatura eletrônica deste conteúdo com minha conta.
            </label>
          </RecordForm>
        </div>
      </details>}
    </section>
  );
}
