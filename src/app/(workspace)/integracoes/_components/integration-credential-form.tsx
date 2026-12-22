"use client";

import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useActionState, useState } from "react";
import { ChevronDown, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  integrationLabels,
  integrationResources,
} from "@/lib/integration-contract";
import { issueIntegrationCredential } from "../_actions/integration-actions";

export function IntegrationCredentialForm({ unitId }: { unitId: string }) {
  const [open, setOpen] = useState(false);
  const [result, submit, pending] = useActionState(
    async (
      previous: Awaited<ReturnType<typeof issueIntegrationCredential>> | null,
      data: FormData,
    ) => {
      const response = await issueIntegrationCredential(unitId, previous, data);
      setOpen(true);
      return response;
    },
    null,
  );

  return (
    <Card className="p-3">
      <Collapsible open={open} onOpenChange={setOpen}>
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
          Nova credencial da unidade
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted className="mt-3 space-y-4">
          <form action={submit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field className="gap-2">
                <FieldLabel htmlFor="integration-name">
                  Nome da integração
                </FieldLabel>
                <Input
                  id="integration-name"
                  name="name"
                  required
                  maxLength={80}
                  placeholder="Ex.: ERP de manutenção"
                />
              </Field>
              <Field className="gap-2">
                <FieldLabel htmlFor="integration-valid-days">
                  Dias de validade
                </FieldLabel>
                <Input
                  id="integration-valid-days"
                  name="valid_days"
                  required
                  type="number"
                  min={1}
                  max={180}
                  defaultValue={90}
                />
              </Field>
            </div>
            <FieldSet className="gap-3">
              <FieldLegend variant="label">Permissões de leitura</FieldLegend>
              <div className="flex flex-wrap gap-4">
                {integrationResources.map((resource) => (
                  <Field
                    orientation="horizontal"
                    className="w-auto"
                    key={resource}
                  >
                    <Checkbox
                      id={"integration-scope-" + resource}
                      name="scope"
                      value={resource + ":read"}
                    />
                    <FieldLabel htmlFor={"integration-scope-" + resource}>
                      {integrationLabels[resource]}
                    </FieldLabel>
                  </Field>
                ))}
              </div>
            </FieldSet>
            {result?.status === "error" && (
              <Alert variant="destructive">
                <AlertDescription>{result.message}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" disabled={pending}>
              <KeyRound aria-hidden="true" />
              {pending ? "Gerando…" : "Gerar credencial"}
            </Button>
          </form>
          {result?.status === "success" && (
            <Alert role="status">
              <AlertDescription>
                <Field className="gap-2">
                  <FieldLabel htmlFor="integration-issued-key">
                    Copie a chave agora. Ela aparece apenas nesta emissão.
                  </FieldLabel>
                  <Input
                    id="integration-issued-key"
                    readOnly
                    value={result.token}
                    spellCheck={false}
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
              </AlertDescription>
            </Alert>
          )}
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
