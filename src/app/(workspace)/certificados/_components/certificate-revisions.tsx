import { Card, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { ChevronDown, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { signCertificate } from "../_actions/certificate-signing";

type Props = {
  id: string;
  unitId?: string;
  activeRevision: number;
  revisions: number[];
  note: string;
  canSign: boolean;
};

export function CertificateRevisions({
  id,
  unitId,
  activeRevision,
  revisions,
  note,
  canSign,
}: Props) {
  const latest = revisions[0] ?? 0;
  function revisionHref(revision: number): string {
    const params = new URLSearchParams({ id, revisao: String(revision) });
    if (unitId) params.set("unidade", unitId);
    return "/certificados?" + params;
  }

  return (
    <Card
      role="region"
      className="gap-3 px-4 no-print"
      aria-labelledby="certificate-editions-title"
    >
      <CardTitle>
        <h2
          id="certificate-editions-title"
          className="flex items-center gap-2 font-semibold"
        >
          <History aria-hidden="true" size={18} /> Assinatura e revisões
        </h2>
      </CardTitle>
      {latest > 0 ? (
        <nav
          className="flex flex-wrap gap-2"
          aria-label="Revisões do certificado"
        >
          {[...revisions, 0].map((revision) => (
            <Button
              key={revision}
              variant={revision === activeRevision ? "secondary" : "outline"}
              size="sm"
              render={
                <Link
                  href={revisionHref(revision)}
                  aria-current={
                    revision === activeRevision ? "page" : undefined
                  }
                />
              }
            >
              {revision === 0
                ? "Original da calibração"
                : "Revisão " +
                  revision +
                  (revision === latest ? " · atual" : " · substituída")}
            </Button>
          ))}
        </nav>
      ) : (
        <p className="text-sm text-muted-foreground">
          Ainda não há uma revisão assinada para esta calibração.
        </p>
      )}
      {canSign && activeRevision === latest && (
        <Collapsible className="rounded-md border border-border p-3">
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left"
              />
            }
          >
            <ChevronDown
              aria-hidden="true"
              className="motion-safe:transition-transform group-aria-expanded:rotate-180"
            />
            {latest
              ? "Preparar e assinar nova revisão"
              : "Assinar primeira revisão"}
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted className="mt-3">
            <RecordForm
              action={signCertificate.bind(null, id, unitId ?? null, latest)}
              idPrefix="sign-certificate"
              submitLabel={
                latest ? "Assinar revisão " + (latest + 1) : "Assinar revisão 1"
              }
              fields={[
                {
                  name: "reason",
                  label: "Justificativa",
                  type: "textarea",
                  optional: latest === 0,
                  maxLength: 1000,
                },
                {
                  name: "note",
                  label: "Nota complementar do certificado",
                  type: "textarea",
                  value: note,
                  optional: true,
                  maxLength: 2000,
                },
              ]}
            >
              <div className="flex items-start gap-2">
                <Checkbox
                  id="certificate-accept-signature"
                  name="confirm"
                  value="on"
                  required
                  className="mt-0.5"
                />
                <Label
                  htmlFor="certificate-accept-signature"
                  className="leading-normal"
                >
                  Confirmo a assinatura eletrônica deste conteúdo com minha
                  conta.
                </Label>
              </div>
            </RecordForm>
          </CollapsibleContent>
        </Collapsible>
      )}
    </Card>
  );
}
