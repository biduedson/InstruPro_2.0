import Image from "next/image";
import type { CertificateSignature } from "../_lib/certificate-edition";
import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";

export function CertificateIntegrity({
  signature,
  verificationLink,
}: {
  signature: CertificateSignature;
  verificationLink: CertificateVerificationLink | null;
}) {
  return (
    <section className="min-w-0 break-inside-avoid">
      <h3>Autenticidade · revisão {signature.revision}</h3>
      <div className="flex items-start justify-between gap-2 pt-2 text-xs">
        <div className="min-w-0 space-y-1">
          {verificationLink && (
            <>
              <p>Verifique este certificado pelo QR Code.</p>
              <a
                href={verificationLink.url}
                className="block break-all underline"
              >
                {verificationLink.url}
              </a>
            </>
          )}
          <p>Impressão digital SHA-256 do conteúdo registrado</p>
          <code className="block break-all text-[9px]">
            {signature.fingerprint}
          </code>
        </div>
        {verificationLink && (
          <Image
            src={verificationLink.qrImage}
            alt="QR Code para verificar o certificado"
            width={82}
            height={82}
            className="shrink-0"
            unoptimized
          />
        )}
      </div>
      {signature.reason && (
        <p className="certificate-note">Justificativa: {signature.reason}</p>
      )}
      {signature.note && (
        <p className="certificate-note">Nota complementar: {signature.note}</p>
      )}
    </section>
  );
}
