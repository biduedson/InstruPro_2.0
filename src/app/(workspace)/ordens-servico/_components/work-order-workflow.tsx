import { Card, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";
import { ChevronDown, FileCheck2 } from "lucide-react";
import { RecordForm } from "@/components/shared/record-form";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/types/calibration";
import { transitionWorkOrder } from "../_actions/work-order-actions";
import {
  getWorkOrderCalibrations,
  getWorkOrderExecutors,
} from "../_lib/work-order-data";
import type { WorkOrder, WorkOrderAction } from "../_lib/work-order-schema";

type Props = {
  item: WorkOrder;
  actorId?: string;
  canEdit: boolean;
  canManage: boolean;
};

export async function WorkOrderWorkflow({
  item,
  actorId,
  canEdit,
  canManage,
}: Props) {
  if (!canEdit || item.state === "completed" || item.state === "canceled")
    return null;
  const isExecutor = !!actorId && actorId === item.executor_id;
  const canAssign =
    canManage && (item.state === "open" || item.state === "in_progress");
  const canStart = isExecutor && item.state === "open";
  const canSubmit = isExecutor && item.state === "in_progress" && !!actorId;
  const canReview =
    canManage && !isExecutor && item.state === "awaiting_approval";
  const canCancel =
    canManage || (actorId === item.requester_id && item.state === "open");
  if (!canAssign && !canStart && !canSubmit && !canReview && !canCancel)
    return null;

  const [executors, calibrations] = await Promise.all([
    canAssign ? getWorkOrderExecutors(item.workspace_unit_id) : null,
    canSubmit && actorId
      ? getWorkOrderCalibrations(
          item.workspace_unit_id,
          item.instrument_id,
          actorId,
        )
      : null,
  ]);
  const action = (name: WorkOrderAction) =>
    transitionWorkOrder.bind(null, item.id, item.version, name);
  return (
    <Card className="gap-3 px-4">
      <CardTitle>
        <h2>Ações da ordem</h2>
      </CardTitle>
      {canAssign &&
        (executors?.length ? (
          <Collapsible className="rounded-lg border p-3">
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
              Atribuir executor
            </CollapsibleTrigger>
            <CollapsibleContent keepMounted className="mt-3 space-y-3">
              {item.state === "in_progress" && (
                <p className="mt-2 text-sm">
                  Ao trocar o executor, a ordem volta ao estado Aberta.
                </p>
              )}
              <RecordForm
                action={action("assign")}
                idPrefix="assign"
                fields={[]}
                submitLabel="Atribuir executor"
              >
                <Field className="min-w-0 gap-2">
                  <FieldLabel htmlFor="work-order-executor">
                    Executor
                  </FieldLabel>
                  <NativeSelect
                    id="work-order-executor"
                    name="executor"
                    defaultValue={item.executor_id ?? ""}
                    required
                    className="w-full"
                  >
                    <NativeSelectOption value="" disabled>
                      Selecione o executor
                    </NativeSelectOption>
                    {executors.map((person) => (
                      <NativeSelectOption
                        value={person.account_id}
                        key={person.account_id}
                      >
                        {person.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              </RecordForm>
            </CollapsibleContent>
          </Collapsible>
        ) : executors ? (
          <p className="text-sm text-muted-foreground">
            Nenhum executor ativo na unidade.
          </p>
        ) : (
          <Alert variant="destructive">
            <AlertDescription>
              Não foi possível consultar os executores.
            </AlertDescription>
          </Alert>
        ))}
      {canStart && (
        <RecordForm
          action={action("start")}
          idPrefix="start"
          fields={[]}
          submitLabel="Iniciar execução"
        />
      )}
      {canSubmit && (
        <div className="space-y-3 rounded-lg border p-3">
          <Button
            variant="outline"
            render={
              <Link
                href={
                  "/calibracoes?unidade=" +
                  item.workspace_unit_id +
                  "&tag=" +
                  encodeURIComponent(item.instrument_tag)
                }
              />
            }
          >
            <FileCheck2 aria-hidden="true" /> Abrir calibrações do instrumento
          </Button>
          {calibrations?.length ? (
            <RecordForm
              action={action("submit")}
              idPrefix="submit"
              fields={[
                {
                  name: "note",
                  label: "Relato da execução",
                  type: "textarea",
                  maxLength: 2000,
                },
              ]}
              submitLabel="Enviar para aprovação"
            >
              <Field className="gap-2">
                <FieldLabel htmlFor="work-order-calibration">
                  Certificado da calibração liberada
                </FieldLabel>
                <NativeSelect
                  id="work-order-calibration"
                  name="calibration"
                  defaultValue=""
                  required
                  className="w-full"
                >
                  <NativeSelectOption value="" disabled>
                    Selecione a calibração
                  </NativeSelectOption>
                  {calibrations.map((record) => (
                    <NativeSelectOption key={record.id} value={record.id}>
                      {record.certificate_number} ·{" "}
                      {formatDateLabel(record.execution_date)} · {record.result}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            </RecordForm>
          ) : calibrations ? (
            <p className="text-sm text-muted-foreground">
              Conclua uma calibração deste instrumento e aguarde a liberação
              para vincular o certificado.
            </p>
          ) : (
            <Alert variant="destructive">
              <AlertDescription>
                Não foi possível consultar as calibrações.
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}
      {canReview && (
        <div className="grid gap-3 sm:grid-cols-2">
          <RecordForm
            action={action("approve")}
            idPrefix="approve"
            fields={[
              {
                name: "note",
                label: "Justificativa da aprovação",
                type: "textarea",
                maxLength: 2000,
              },
            ]}
            submitLabel="Aprovar ordem"
          />
          <RecordForm
            action={action("return")}
            idPrefix="return"
            fields={[
              {
                name: "note",
                label: "Correção solicitada",
                type: "textarea",
                maxLength: 2000,
              },
            ]}
            submitLabel="Devolver para execução"
          />
        </div>
      )}
      {canCancel && (
        <Collapsible className="rounded-lg border p-3">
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
            Cancelar ordem
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted className="mt-3 space-y-3">
            <RecordForm
              action={action("cancel")}
              idPrefix="cancel"
              fields={[
                {
                  name: "note",
                  label: "Motivo do cancelamento",
                  type: "textarea",
                  maxLength: 2000,
                },
              ]}
              submitLabel="Cancelar ordem"
            />
          </CollapsibleContent>
        </Collapsible>
      )}
    </Card>
  );
}
