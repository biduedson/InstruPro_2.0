import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { RecordForm } from "@/components/shared/record-form";
import { transferInstrument } from "../_actions/transfer-instrument";
import type { InstrumentScope } from "../_lib/instrument-scopes";

type Props = { instrumentId: string; scopes: InstrumentScope[] };

export function InstrumentTransferForm({ instrumentId, scopes }: Props) {
  return (
    <Card><CardContent><Collapsible className="space-y-3">
      <CollapsibleTrigger render={<Button type="button" variant="ghost" className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left" />}>
        <ChevronDown aria-hidden="true" className="motion-safe:transition-transform group-aria-expanded:rotate-180" />
        Transferir para uma unidade
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted className="mt-2 space-y-3">
        <p className="text-sm text-muted-foreground">
          O cadastro e o histórico do instrumento passarão a ser visíveis para os membros da unidade escolhida.
          Calibrações concluídas mantêm os certificados e as referências registradas na emissão.
        </p>
        <RecordForm idPrefix="instrument-transfer" fields={[]} submitLabel="Confirmar transferência"
          action={transferInstrument.bind(null, instrumentId)}>
          <Field>
            <FieldLabel htmlFor="instrument-transfer-unit">Unidade de destino</FieldLabel>
            <NativeSelect id="instrument-transfer-unit" name="unit_id" required defaultValue="" className="w-full max-w-md [&>select]:h-10">
              <NativeSelectOption value="" disabled>Selecione a unidade</NativeSelectOption>
              {scopes.map((scope) => <NativeSelectOption key={scope.id} value={scope.id}>{scope.company} · {scope.name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field orientation="horizontal" className="items-start">
            <Checkbox id="instrument-transfer-history" name="include_calibration_records" value="on" className="mt-0.5" />
            <FieldLabel htmlFor="instrument-transfer-history" className="font-normal">
            Incluir calibrações e rascunhos. Os membros da unidade poderão consultar os certificados. Apenas o autor poderá retomar os rascunhos e usar as evidências já vinculadas.
            </FieldLabel>
          </Field>
          <Field orientation="horizontal" className="items-start">
            <Checkbox id="instrument-transfer-confirm" name="confirmed" value="on" required className="mt-0.5" />
            <FieldLabel htmlFor="instrument-transfer-confirm" className="font-normal">
            Confirmo que o cadastro e o histórico ficarão disponíveis na unidade de destino.
            </FieldLabel>
          </Field>
        </RecordForm>
      </CollapsibleContent>
    </Collapsible></CardContent></Card>
  );
}
