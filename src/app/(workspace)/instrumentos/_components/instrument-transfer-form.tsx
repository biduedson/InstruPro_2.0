import { RecordForm } from "@/components/shared/record-form";
import { transferInstrument } from "../_actions/transfer-instrument";
import type { InstrumentScope } from "../_lib/instrument-scopes";

type Props = { instrumentId: string; scopes: InstrumentScope[] };

export function InstrumentTransferForm({ instrumentId, scopes }: Props) {
  return (
    <details className="dashboard-panel space-y-3">
      <summary className="cursor-pointer font-semibold">Transferir para uma unidade</summary>
      <p className="text-sm text-muted-foreground">
        O cadastro e o histórico do instrumento passarão a ser visíveis para os membros da unidade escolhida.
        Calibrações concluídas mantêm os certificados e as referências registradas na emissão.
      </p>
      <RecordForm idPrefix="instrument-transfer" fields={[]} submitLabel="Confirmar transferência"
        action={transferInstrument.bind(null, instrumentId)}>
        <div className="space-y-1.5">
          <label htmlFor="instrument-transfer-unit" className="block text-sm font-medium">Unidade de destino</label>
          <select id="instrument-transfer-unit" name="unit_id" required defaultValue=""
            className="w-full max-w-md rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
            <option value="" disabled>Selecione a unidade</option>
            {scopes.map((scope) => <option key={scope.id} value={scope.id}>{scope.company} · {scope.name}</option>)}
          </select>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="include_calibration_records" className="mt-0.5 size-4 accent-primary" />
          Incluir calibrações e rascunhos. Os membros da unidade poderão consultar os certificados. Apenas o autor poderá retomar os rascunhos e usar as evidências já vinculadas.
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirmed" required className="mt-0.5 size-4 accent-primary" />
          Confirmo que o cadastro e o histórico ficarão disponíveis na unidade de destino.
        </label>
      </RecordForm>
    </details>
  );
}
