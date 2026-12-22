import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Field, FieldLabel } from "@/components/ui/field";
import { RecordForm } from "@/components/shared/record-form";
import { getInstruments } from "../../instrumentos/_lib/instrument-data";
import { createWorkOrder } from "../_actions/work-order-actions";
import { priorityLabels, workOrderPriority } from "../_lib/work-order-schema";

export async function WorkOrderCreateForm({
  unitId,
  today,
}: {
  unitId: string;
  today: string;
}) {
  const inventory = await getInstruments({
    workspaceUnitId: unitId,
    all: true,
  });
  if (inventory.errorMessage)
    return (
      <Alert variant="destructive">
        <AlertDescription>{inventory.errorMessage}</AlertDescription>
      </Alert>
    );
  if (!inventory.instruments.length)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>
            Cadastre um instrumento na unidade para abrir uma ordem.
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    );

  return (
    <Card className="gap-0 p-3">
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
          Abrir ordem de serviço
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted className="mt-3">
          <RecordForm
            idPrefix="create-order"
            action={createWorkOrder.bind(null, unitId)}
            submitLabel="Criar ordem"
            fields={[
              { name: "title", label: "Título", maxLength: 120 },
              {
                name: "description",
                label: "Descrição do serviço",
                type: "textarea",
                maxLength: 2000,
              },
              { name: "due", label: "Prazo", type: "date", value: today },
            ]}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field className="min-w-0 gap-2">
                <FieldLabel htmlFor="work-order-instrument">
                  Instrumento
                </FieldLabel>
                <NativeSelect
                  id="work-order-instrument"
                  name="instrument"
                  required
                  defaultValue=""
                  className="w-full"
                >
                  <NativeSelectOption value="" disabled>
                    Selecione o instrumento
                  </NativeSelectOption>
                  {inventory.instruments.map((item) => (
                    <NativeSelectOption key={item.id} value={item.id}>
                      {item.tag} · {item.description}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <Field className="min-w-0 gap-2">
                <FieldLabel htmlFor="work-order-priority">
                  Prioridade
                </FieldLabel>
                <NativeSelect
                  id="work-order-priority"
                  name="priority"
                  defaultValue="normal"
                  className="w-full"
                >
                  {workOrderPriority.options.map((priority) => (
                    <NativeSelectOption key={priority} value={priority}>
                      {priorityLabels[priority]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            </div>
          </RecordForm>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
