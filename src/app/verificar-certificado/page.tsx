import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { BrandMark } from "@/components/layout/brand-mark";
import { completeCertificatePath } from "@/lib/certificate-verification-path";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { VerificationLookup } from "./_components/verification-lookup";
import { VerificationResult } from "./_components/verification-result";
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
  const record = result?.record ?? null;

  return (
    <main className="min-h-svh bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <div className="w-32 rounded-md bg-white px-2 py-1 sm:w-40"><BrandMark /></div>
          <ThemeToggle variant="outline" />
        </div>
      </header>
      <div className="mx-auto grid max-w-3xl gap-5 px-4 py-7 sm:px-8 sm:py-12">
        <div className="flex items-start gap-3">
          <div className="shrink-0 rounded-xl bg-primary/10 p-2.5 text-primary"><ShieldCheck aria-hidden="true" className="size-5" /></div>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Autenticidade do certificado</h1>
            {!record && <p className="text-sm text-muted-foreground">Consulte o certificado pelo QR Code ou pelo código impresso no documento.</p>}
          </div>
        </div>

        {record && code.success && <>
          <VerificationResult record={record} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button render={<Link href={completeCertificatePath(code.data)} prefetch={false} />}>
              <LockKeyhole aria-hidden="true" /> Ver certificado completo
            </Button>
            <p className="text-sm text-muted-foreground">Disponível para contas autorizadas.</p>
          </div>
        </>}
        {params.codigo !== undefined && !record && (
          <Alert role="status"><AlertDescription>
            {result?.unavailable ? "O serviço de verificação está indisponível. Tente novamente."
              : "Não foi possível confirmar um certificado com este código."}
          </AlertDescription></Alert>
        )}
        <VerificationLookup code={input.slice(0, 64)} verified={record !== null} />
        <Button variant="ghost" className="justify-self-start" render={<Link href="/login" />}>Entrar no CalibSys <ArrowRight aria-hidden="true" /></Button>
      </div>
    </main>
  );
}
