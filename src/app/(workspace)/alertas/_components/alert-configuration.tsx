import { RecordForm } from "@/components/shared/record-form";
import { saveAlertPolicy } from "../_actions/alert-actions";
import { getAlertConfiguration } from "../_lib/alert-data";

export async function AlertConfiguration({ unitId }: { unitId: string }) {
  const result = await getAlertConfiguration(unitId);
  if (!result) return <p role="alert">Não foi possível carregar a política de alertas.</p>;
  const { policy, members } = result;

  return (
    <details className="dashboard-panel">
      <summary className="cursor-pointer font-semibold">Configurar alertas da unidade</summary>
      <div className="mt-4">
        <RecordForm key={policy.version} idPrefix="alert-policy" action={saveAlertPolicy.bind(null, unitId, policy.version)}
          submitLabel="Salvar política" fields={[
            { name: "lead", label: "Antecedência em dias (0 a 30)", type: "number", value: policy.lead_days },
            { name: "repeat", label: "Repetir a cada quantos dias (1 a 30)", type: "number", value: policy.repeat_days },
            { name: "escalation", label: "Dias de atraso para escalonar (1 a 90)", type: "number", value: policy.escalation_days },
          ]}>
          <fieldset className="flex flex-wrap gap-4 text-sm">
            <legend className="mb-2 font-medium">Canais de entrega</legend>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="enabled" defaultChecked={policy.enabled} /> Ativar na caixa do CalibSys
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="email" defaultChecked={policy.email_enabled} /> Enviar também por e-mail
            </label>
          </fieldset>
          <p className="text-sm text-muted-foreground">O e-mail depende de um provedor configurado e de um endereço confirmado na conta.</p>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Destinatários com vínculo ativo</legend>
            {members.map((member) => <div key={member.account_id} className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-md border px-3 py-2 text-sm">
              <p id={"recipient-" + member.account_id} className="min-w-40 flex-1 font-semibold">{member.label}</p>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="recipient" value={member.account_id}
                  aria-label={"Avisos de vencimento para " + member.label} defaultChecked={policy.recipients.includes(member.account_id)} /> Vencimento
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="escalate" value={member.account_id}
                  aria-label={"Escalonamento para " + member.label} defaultChecked={policy.escalations.includes(member.account_id)} /> Escalonamento
              </label>
            </div>)}
          </fieldset>
        </RecordForm>
      </div>
    </details>
  );
}
