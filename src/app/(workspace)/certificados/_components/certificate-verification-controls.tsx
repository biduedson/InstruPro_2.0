import { Card, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ChevronDown, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { changeCertificateVerification } from "../_actions/certificate-verification";
import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";

type Props = { id: string; unitId?: string; revision: number; canManage: boolean;
  link: CertificateVerificationLink | null; failed: boolean };

export function CertificateVerificationControls({ id, unitId, revision, canManage, link, failed }: Props) {
  if (failed) return <Alert variant="destructive" className="no-print"><AlertDescription>Não foi possível consultar o link público desta revisão.</AlertDescription></Alert>;
  if (!canManage && !link) return null;
  return (
    <Card className="gap-3 px-4 no-print">
      <CardTitle><h2>Consulta de autenticidade · revisão {revision}</h2></CardTitle>
      {link ? <div className="space-y-2">
        <Field className="gap-2">
          <FieldLabel htmlFor="certificate-public-link">Link público desta revisão</FieldLabel>
          <Input id="certificate-public-link" readOnly value={link.url} />
        </Field>
        <Button variant="outline" render={<a href={link.url} target="_blank" rel="noreferrer" />}>
          <ExternalLink aria-hidden="true" /> Abrir consulta pública
        </Button>
      </div> : <p className="text-sm text-muted-foreground">A consulta será liberada para quem tiver o link desta revisão.</p>}
      {canManage && <Collapsible className="rounded-md border border-border p-3">
        <CollapsibleTrigger render={<Button type="button" variant="ghost" className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left" />}>
          <ChevronDown aria-hidden="true" className="motion-safe:transition-transform group-aria-expanded:rotate-180" />
          {link ? "Revogar link" : "Gerar link de verificação"}
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted className="mt-3"><RecordForm key={link?.code ?? "private"} fields={[]} idPrefix="verify-certificate"
          action={changeCertificateVerification.bind(null, { id, unitId: unitId ?? null, revision, publish: !link, token: link?.code ?? null })}
          submitLabel={link ? "Revogar link atual" : "Publicar consulta"}>
          {link ? <p className="text-sm">O link impresso nos documentos deixará de funcionar.</p>
            : <div className="flex items-start gap-2">
              <Checkbox id="certificate-accept-public" name="confirm_public" value="on" required className="mt-0.5" />
              <Label htmlFor="certificate-accept-public" className="leading-normal">Autorizo a consulta pública do número, revisão, data de assinatura, situação e SHA-256.</Label>
            </div>}
        </RecordForm></CollapsibleContent>
      </Collapsible>}
    </Card>
  );
}
