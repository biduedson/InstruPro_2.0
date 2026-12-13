import { RecordForm } from "@/components/shared/record-form";
import { integrationLabels } from "@/lib/integration-contract";
import { revokeIntegrationCredential } from "../_actions/integration-actions";
import type { IntegrationCredential, IntegrationRequest } from "../_lib/integration-management-data";

type Props = { unitId: string; credentials: IntegrationCredential[]; calls: IntegrationRequest[]; asOf: number };
const dateTime = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export function IntegrationRecords({ unitId, credentials, calls, asOf }: Props) {
  const credentialLabels = new Map(credentials.map((item) => [item.id, item.label]));
  return (
    <>
      <section className="dashboard-panel space-y-3" aria-labelledby="integration-credentials">
        <h2 id="integration-credentials" className="font-semibold">Credenciais</h2>
        {credentials.length === 0 ? <p>Nenhuma credencial emitida nesta unidade.</p>
          : <ul className="space-y-3">{credentials.map((item) => {
            const expired = Date.parse(item.expires_at) <= asOf;
            const state = item.revoked_at ? "Revogada" : expired ? "Expirada" : "Ativa";
            return <li key={item.id} className="space-y-2 rounded-md border border-border p-3 text-sm">
              <p><strong>{item.label}</strong> · {state} · {item.id.slice(0, 8)}</p>
              <p>Validade até {dateTime.format(new Date(item.expires_at))}</p>
              <p className="break-words text-muted-foreground">{item.scopes.join(" · ")}</p>
              {!item.revoked_at && !expired && <details>
                <summary className="cursor-pointer text-sm">Revogar esta credencial</summary>
                <RecordForm fields={[]} action={revokeIntegrationCredential.bind(null, unitId, item.id)}
                  idPrefix={"revoke-" + item.id} submitLabel="Revogar credencial">
                  <p className="text-sm">As próximas chamadas com esta chave serão recusadas.</p>
                </RecordForm>
              </details>}
            </li>;
          })}</ul>}
      </section>
      <section className="space-y-3" aria-labelledby="integration-calls">
        <h2 id="integration-calls" className="font-semibold">Últimas 50 chamadas registradas</h2>
        {calls.length === 0 ? <p>Nenhuma chamada registrada.</p>
          : <div className="dashboard-table-frame"><div className="dashboard-table-scroll">
            <table className="dashboard-table">
              <thead><tr><th scope="col">Data</th><th scope="col">Credencial</th><th scope="col">Recurso</th>
                <th scope="col">HTTP</th><th scope="col">Registros</th><th scope="col">Identificador</th></tr></thead>
              <tbody>{calls.map((call) => <tr key={call.id}>
                <td>{dateTime.format(new Date(call.requested_at))}</td>
                <td>{credentialLabels.get(call.credential_id) ?? call.credential_id.slice(0, 8)}</td>
                <td>{integrationLabels[call.resource]}</td><td>{call.status}</td><td>{call.records_returned}</td>
                <td><code>{call.id}</code></td>
              </tr>)}</tbody>
            </table>
          </div></div>}
      </section>
    </>
  );
}
