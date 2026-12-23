import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field";
import { RecordForm } from "@/components/shared/record-form";
import { saveAlertPolicy } from "../_actions/alert-actions";
import { getAlertConfiguration } from "../_lib/alert-data";

export async function AlertConfiguration({ unitId }: { unitId: string }) {
  const result = await getAlertConfiguration(unitId);
  if (!result)
    return (
      <Alert variant="destructive">
        <AlertDescription>
          Não foi possível carregar a política de alertas.
        </AlertDescription>
      </Alert>
    );
  const { policy, members } = result;

  return (
    <Card className="p-3">
      <Collapsible>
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
          Configurar alertas da unidade
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted className="mt-3">
          <RecordForm
            key={policy.version}
            idPrefix="alert-policy"
            action={saveAlertPolicy.bind(null, unitId, policy.version)}
            submitLabel="Salvar política"
            fields={[
              {
                name: "lead",
                label: "Antecedência em dias (0 a 30)",
                type: "number",
                value: policy.lead_days,
              },
              {
                name: "repeat",
                label: "Repetir a cada quantos dias (1 a 30)",
                type: "number",
                value: policy.repeat_days,
              },
              {
                name: "escalation",
                label: "Dias de atraso para escalonar (1 a 90)",
                type: "number",
                value: policy.escalation_days,
              },
            ]}
          >
            <FieldSet className="gap-2">
              <FieldLegend variant="label">Canais de entrega</FieldLegend>
              <Field orientation="horizontal">
                <Checkbox
                  id="alert-policy-enabled"
                  name="enabled"
                  value="on"
                  defaultChecked={policy.enabled}
                />
                <FieldLabel htmlFor="alert-policy-enabled">
                  Ativar na caixa do CalibSys
                </FieldLabel>
              </Field>
              <Field orientation="horizontal">
                <Checkbox
                  id="alert-policy-email"
                  name="email"
                  value="on"
                  defaultChecked={policy.email_enabled}
                />
                <FieldLabel htmlFor="alert-policy-email">
                  Enviar também por e-mail
                </FieldLabel>
              </Field>
            </FieldSet>
            <p className="text-sm text-muted-foreground">
              O e-mail depende de um provedor configurado e de um endereço
              confirmado na conta.
            </p>
            <FieldSet className="gap-3">
              <FieldLegend variant="label">
                Destinatários com vínculo ativo
              </FieldLegend>
              {members.map((member) => (
                <div
                  key={member.account_id}
                  className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-md border px-3 py-2 text-sm"
                >
                  <p
                    id={"recipient-" + member.account_id}
                    className="min-w-40 flex-1 font-semibold"
                  >
                    {member.label}
                  </p>
                  <Field orientation="horizontal" className="w-auto">
                    <Checkbox
                      id={"alert-policy-recipient-" + member.account_id}
                      name="recipient"
                      value={member.account_id}
                      aria-label={"Avisos de vencimento para " + member.label}
                      defaultChecked={policy.recipients.includes(
                        member.account_id,
                      )}
                    />
                    <FieldLabel
                      htmlFor={"alert-policy-recipient-" + member.account_id}
                    >
                      Vencimento
                    </FieldLabel>
                  </Field>
                  <Field orientation="horizontal" className="w-auto">
                    <Checkbox
                      id={"alert-policy-escalate-" + member.account_id}
                      name="escalate"
                      value={member.account_id}
                      aria-label={"Escalonamento para " + member.label}
                      defaultChecked={policy.escalations.includes(
                        member.account_id,
                      )}
                    />
                    <FieldLabel
                      htmlFor={"alert-policy-escalate-" + member.account_id}
                    >
                      Escalonamento
                    </FieldLabel>
                  </Field>
                </div>
              ))}
            </FieldSet>
          </RecordForm>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
