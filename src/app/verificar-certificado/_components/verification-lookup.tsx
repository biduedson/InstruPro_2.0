import { ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function VerificationLookup({ code, verified }: { code: string; verified: boolean }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Collapsible defaultOpen={!verified}>
        <CollapsibleTrigger render={<Button variant="ghost" className="group h-auto w-full justify-between rounded-none px-5 py-4 text-left sm:px-6" />}>
          <span className="flex items-center gap-2"><Search aria-hidden="true" />{verified ? "Verificar outro certificado" : "Consultar por código"}</span>
          <ChevronDown aria-hidden="true" className="group-aria-expanded:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="border-t pt-4 pb-5 sm:px-6">
            <form action="/verificar-certificado" method="get" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <Field className="min-w-0">
                <FieldLabel htmlFor="certificate-verification-code">Código de verificação</FieldLabel>
                <Input id="certificate-verification-code" name="codigo" defaultValue={verified ? "" : code} maxLength={64}
                  placeholder="Digite o código impresso no certificado" required autoComplete="off" spellCheck={false} />
              </Field>
              <Button type="submit"><Search aria-hidden="true" /> Verificar</Button>
            </form>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
