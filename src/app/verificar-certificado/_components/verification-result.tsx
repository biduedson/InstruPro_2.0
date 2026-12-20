import { ChevronDown, History, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatDateLabel } from "@/types/calibration";
import type { VerifiedCertificate } from "../_lib/certificate-verification";

export function VerificationResult({ record }: { record: VerifiedCertificate }) {
  const substituted = record.revision_status === "substituted";
  const Icon = substituted ? History : ShieldCheck;

  return (
    <Card aria-labelledby="verified-certificate" className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-start gap-4 border-b bg-muted/40 p-5 sm:p-6">
        <div className={substituted ? "rounded-xl bg-warning-soft p-3 text-warning" : "rounded-xl bg-success-soft p-3 text-success"}>
          <Icon aria-hidden="true" className="size-6" />
        </div>
        <div className="min-w-0 flex-1 basis-44 space-y-2">
          <h2 id="verified-certificate" className="break-words text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Certificado verificado</h2>
          <p className="break-all font-mono text-sm text-muted-foreground">{record.certificate_number} · Revisão {record.revision}</p>
        </div>
        <Badge variant="outline" className={substituted ? "border-warning/35 bg-warning-soft text-warning" : "border-success/35 bg-success-soft text-success"}>
          {substituted ? "Revisão substituída" : "Revisão atual"}
        </Badge>
      </div>

      <CardContent className="grid gap-5 p-5 sm:p-6">
        {substituted && <p className="rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
          Existe uma revisão mais recente. Solicite a versão atual ao emissor.
        </p>}
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Data da assinatura</dt>
            <dd className="mt-1 text-sm font-semibold">{formatDateLabel(record.signed_on)}</dd>
          </div>
        </dl>
      </CardContent>

      <Collapsible className="border-t">
        <CollapsibleTrigger render={<Button variant="ghost" className="group h-auto w-full justify-between rounded-none px-5 py-4 text-left sm:px-6" />}>
          Detalhes técnicos <ChevronDown aria-hidden="true" className="group-aria-expanded:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="grid gap-2 pt-1 pb-5 text-sm sm:px-6">
            <p className="font-medium">Impressão digital SHA-256 do conteúdo registrado</p>
            <code className="break-all rounded-md bg-muted p-3 text-xs text-foreground">{record.fingerprint}</code>
            <p className="text-muted-foreground">Compare este código com a impressão digital do certificado recebido.</p>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
