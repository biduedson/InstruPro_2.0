"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { integrationLabels, integrationResources } from "@/lib/integration-contract";
import { issueIntegrationCredential } from "../_actions/integration-actions";

export function IntegrationCredentialForm({ unitId }: { unitId: string }) {
  const [result, submit, pending] = useActionState(issueIntegrationCredential.bind(null, unitId), null);
  const control = "rounded-md border border-input bg-background px-3 py-2 text-sm";

  return (
    <details className="dashboard-panel" open={result ? true : undefined}>
      <summary className="cursor-pointer font-semibold">Nova credencial da unidade</summary>
      <form action={submit} className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Nome da integração
            <input name="name" required maxLength={80} className={control} placeholder="Ex.: ERP de manutenção" />
          </label>
          <label className="grid gap-1 text-sm">Dias de validade
            <input name="valid_days" required type="number" min={1} max={180} defaultValue={90} className={control} />
          </label>
        </div>
        <fieldset className="flex flex-wrap gap-3">
          <legend className="mb-2 text-sm font-medium">Permissões de leitura</legend>
          {integrationResources.map((resource) => <label className="flex items-center gap-2 text-sm" key={resource}>
            <input type="checkbox" name="scope" value={resource + ":read"} /> {integrationLabels[resource]}
          </label>)}
        </fieldset>
        {result?.status === "error" && <p role="alert" className="text-sm">{result.message}</p>}
        <Button type="submit" disabled={pending}><KeyRound aria-hidden="true" />{pending ? "Gerando…" : "Gerar credencial"}</Button>
      </form>
      {result?.status === "success" && <label className="mt-4 grid gap-2 rounded-md border border-border p-3 text-sm">
        Copie a chave agora. Ela aparece apenas nesta emissão.
        <input readOnly value={result.token} spellCheck={false} autoComplete="off" className={control + " w-full font-mono"} />
      </label>}
    </details>
  );
}
