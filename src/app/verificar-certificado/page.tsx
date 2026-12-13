import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/types/calibration";
import { getCertificateVerification } from "./_lib/certificate-verification";

export const metadata: Metadata = {
  title: "Verificar certificado | CalibSys",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function VerifyCertificatePage({ searchParams }: Props) {
  const params = await searchParams;
  const input = typeof params.codigo === "string" ? params.codigo.trim() : "";
  const code = z.uuidv4().safeParse(input);
  const result = code.success ? await getCertificateVerification(code.data) : null;
  const record = result?.record;
  const substituted = record?.revision_status === "substituted";

  return (
    <main className="mx-auto grid min-h-svh w-full max-w-2xl content-center gap-5 px-4 py-10 sm:px-8">
      <section className="dashboard-panel space-y-4">
        <h1 className="text-2xl font-semibold">Verificar certificado</h1>
        <p className="text-sm text-muted-foreground">Informe o código impresso no certificado para consultar a revisão registrada.</p>
        <form action="/verificar-certificado" method="get" className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-48 flex-1 gap-1 text-sm">Código de verificação
            <input name="codigo" defaultValue={input.slice(0, 64)} maxLength={64} required autoComplete="off" spellCheck={false}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </label>
          <Button type="submit"><Search aria-hidden="true" /> Verificar</Button>
        </form>
        {params.codigo !== undefined && !record && (
          <p role="status" className="text-sm">
            {result?.unavailable ? "O serviço de verificação está indisponível. Tente novamente."
              : "Não foi possível confirmar um certificado com este código."}
          </p>
        )}
      </section>
      {record && <section aria-labelledby="verified-certificate" className="dashboard-panel space-y-3">
        <h2 id="verified-certificate" className="text-lg font-semibold">{record.certificate_number} · Revisão {record.revision}</h2>
        <p className={"dashboard-status " + (substituted ? "dashboard-status-warning" : "dashboard-status-success")}>
          {substituted ? "Revisão substituída" : "Revisão atual"}
        </p>
        {substituted && <p className="text-sm">Existe uma revisão mais recente deste certificado.</p>}
        <dl className="space-y-3 text-sm">
          <div><dt className="text-muted-foreground">Data da assinatura</dt><dd>{formatDateLabel(record.signed_on)}</dd></div>
          <div><dt className="text-muted-foreground">Impressão digital SHA-256 do conteúdo registrado</dt>
            <dd><code className="break-all">{record.fingerprint}</code></dd></div>
        </dl>
        <p className="text-xs text-muted-foreground">Compare a impressão digital exibida aqui com a do certificado recebido.</p>
      </section>}
      <div><Button variant="ghost" render={<Link href="/login" />}><ArrowRight aria-hidden="true" /> Entrar no CalibSys</Button></div>
    </main>
  );
}
