import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import Link from "next/link";
import { AlertTriangle, Gauge, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { ROLE_LABELS } from "@/lib/profile";
import { changeUnitDirectory } from "../_actions/unit-directory-actions";
import { UNIT_ROLES, type WorkspaceUnit } from "../_lib/unit-directory-schema";

type Props = { unit: WorkspaceUnit; accountId: string };

export function WorkspaceUnitDetails({ unit, accountId }: Props) {
  const owner = unit.workspace_organizations.created_by === accountId;
  const membership = unit.workspace_unit_members.find((member) => member.account_id === accountId);
  const manages = owner || (membership?.role === "admin" && membership.accepted_at !== null);

  return (
    <Card role="region" aria-labelledby="unit-details">
      <CardHeader>
        <CardTitle><h2 id="unit-details">{unit.name}</h2></CardTitle>
        <CardDescription>{unit.workspace_organizations.name}</CardDescription>
        {(owner || membership) && <Badge variant="secondary">{owner ? "Administração da empresa" : membership && ROLE_LABELS[membership.role]}</Badge>}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {(owner || membership?.accepted_at) && (
            <Button variant="outline" render={<Link href={"/instrumentos?unidade=" + unit.id} />}>
              <Gauge aria-hidden="true" /> Abrir inventário da unidade
            </Button>
          )}
          {(owner || membership?.accepted_at) && (
            <Button variant="outline" render={<Link href={"/nao-conformidades?unidade=" + unit.id} />}>
              <AlertTriangle aria-hidden="true" /> Não conformidades
            </Button>
          )}
          {(manages || (membership?.role === "auditor" && membership.accepted_at !== null)) && (
            <Button variant="outline" render={<Link href={"/auditoria?unidade=" + unit.id} />}>
              <ScrollText aria-hidden="true" /> Auditoria da unidade
            </Button>
          )}
        </div>
        {membership?.accepted_at === null && (
          <RecordForm idPrefix="accept-unit" fields={[]} submitLabel="Aceitar convite"
            action={changeUnitDirectory.bind(null, { command: "accept", unitId: unit.id })} />
        )}
        {manages && (
          <>
            <Separator />
            <div className="space-y-2">
              <h3 className="font-semibold">Revisão de calibrações</h3>
              <p className="text-sm text-muted-foreground">
                {unit.calibration_review_required
                  ? "Novas calibrações passarão por revisão e aprovação de contas distintas."
                  : "Novas calibrações são liberadas ao concluir a execução."}
              </p>
              <RecordForm idPrefix="unit-calibration-review" fields={[]}
                submitLabel={unit.calibration_review_required ? "Desativar para novas calibrações" : "Exigir revisão e aprovação"}
                action={changeUnitDirectory.bind(null, { command: "reviewPolicy", unitId: unit.id,
                  required: !unit.calibration_review_required })} />
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold">Bloqueio por reprovação</h3>
              <p className="text-sm text-muted-foreground">
                {unit.block_failed_calibration
                  ? "Uma reprovação liberada abre uma não conformidade e bloqueia o instrumento."
                  : "O bloqueio automático por reprovação está desativado."}
              </p>
              <RecordForm idPrefix="unit-nonconformity-policy" fields={[]}
                submitLabel={unit.block_failed_calibration ? "Desativar para novas reprovações" : "Ativar bloqueio por reprovação"}
                action={changeUnitDirectory.bind(null, { command: "nonconformityPolicy", unitId: unit.id,
                  required: !unit.block_failed_calibration })} />
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold">Pessoas com vínculo</h3>
              {unit.workspace_unit_members.length === 0 ? <Empty><EmptyHeader><EmptyTitle>Nenhum vínculo cadastrado.</EmptyTitle></EmptyHeader></Empty> : (
                <ul className="divide-y divide-border">
                  {unit.workspace_unit_members.map((member) => (
                    <li key={member.account_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <div className="mb-1 flex flex-wrap items-center gap-2"><span className="font-medium">{ROLE_LABELS[member.role]}</span><Badge variant={member.accepted_at ? "secondary" : "outline"}>{member.accepted_at ? "Ativo" : "Convite pendente"}</Badge></div>
                        <code className="break-all text-xs">{member.account_id}</code>
                      </div>
                      {(owner || member.role !== "admin") && (
                        <RecordForm idPrefix={member.account_id} fields={[]} submitLabel={member.accepted_at ? "Remover acesso" : "Cancelar convite"}
                          action={changeUnitDirectory.bind(null, { command: "revoke", unitId: unit.id, accountId: member.account_id })} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold">Convidar para esta unidade</h3>
              <RecordForm idPrefix="invite-unit" submitLabel="Criar convite"
                action={changeUnitDirectory.bind(null, { command: "invite", unitId: unit.id })}
                fields={[
                  { name: "account", label: "ID da conta convidada", maxLength: 36 },
                  { name: "role", label: "Papel na unidade", value: ROLE_LABELS.viewer, options: UNIT_ROLES.filter((role) => owner || role !== "admin").map((role) => ROLE_LABELS[role]).sort((a, b) => a.localeCompare(b, "pt-BR")) },
                ]} />
            </div>
          </>
        )}
        {owner && (
          <div className="space-y-2">
            <Separator className="mb-4" />
            <h3 className="font-semibold">Adicionar unidade à empresa</h3>
            <RecordForm idPrefix="add-unit" submitLabel="Criar unidade"
              action={changeUnitDirectory.bind(null, { command: "createUnit", organizationId: unit.organization_id })}
              fields={[{ name: "name", label: "Nome da unidade", maxLength: 120 }]} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
