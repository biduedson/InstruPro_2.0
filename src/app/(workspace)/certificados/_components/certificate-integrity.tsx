import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";
import type { CertificateSignature } from "../_lib/certificate-edition";
import { certificateSignerLabels } from "../_lib/certificate-edition";

const signedDate = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo",
});

export function CertificateIntegrity({ signature, verificationLink }: { signature: CertificateSignature; verificationLink: CertificateVerificationLink | null }) {
  return (
    <section className="space-y-2 border-t border-border pt-4 text-sm break-inside-avoid">
      <h3 className="font-semibold">Assinatura eletrônica · revisão {signature.revision}</h3>
      <p>{signature.signer_name} · {certificateSignerLabels[signature.signer_role]} · {signedDate.format(new Date(signature.signed_at))}</p>
      {signature.reason && <p className="whitespace-pre-wrap break-words">Justificativa: {signature.reason}</p>}
      {signature.note && <p className="whitespace-pre-wrap break-words">Nota complementar: {signature.note}</p>}
      <p className="text-muted-foreground">
        Impressão digital SHA-256 do conteúdo registrado
        <code className="block break-all text-foreground">{signature.fingerprint}</code>
      </p>
      {verificationLink && <div className="space-y-1">
        <p>Verificação online · código <code className="break-all">{verificationLink.code}</code></p>
        <a href={verificationLink.url} className="block break-all underline">{verificationLink.url}</a>
      </div>}
    </section>
  );
}
