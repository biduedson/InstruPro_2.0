import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Search, UserPlus } from "lucide-react";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ROLE_LABELS } from "@/lib/profile";
import { manageUnitAccess } from "./_actions/unit-access-actions";
import { UnitAccessDialog } from "./_components/unit-access-dialog";
import { UnitAccessPrivileges } from "./_components/unit-access-privileges";
import { UnitAccessTable } from "./_components/unit-access-table";
import { UnitInviteForm } from "./_components/unit-invite-form";
import { ACCESS_STATUS, getUnitAccess } from "./_lib/unit-access-data";
import { getUnitDirectory, getUnitManagementRole } from "../unidades/_lib/unit-directory-data";
import { UNIT_ROLES } from "@/lib/workspace-unit-roles";
import { DEFAULT_UNIT_INVITE_ROLE } from "./_lib/unit-access-schema";
import { DESCRICOES_DOS_PAPEIS } from "./_lib/unit-role-descriptions";

export const metadata: Metadata = { title: "Usuários e acessos | CalibSys" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function WorkspaceAccessPage({ searchParams }: Props) {
  const [directory, params] = await Promise.all([getUnitDirectory(), searchParams]);
  if (!directory?.units) notFound();
  const units = directory.units.filter((unit) => getUnitManagementRole(unit, directory.accountId) !== null);
  const unitId = z.uuid().safeParse(params.unidade);
  const unit = params.unidade === undefined ? units[0] : units.find((item) => item.id === unitId.data);
  if (!unit) notFound();
  const owner = getUnitManagementRole(unit, directory.accountId) === "owner";
  const result = await getUnitAccess(unit.id);
  const inviteRoles = UNIT_ROLES.filter((role) => owner || role !== "admin").map((role) =>
    ({ label: ROLE_LABELS[role], description: DESCRICOES_DOS_PAPEIS[role] }));

  const query = typeof params.busca === "string" ? params.busca.trim().slice(0, 120) : "";
  const searchTerm = query.toLocaleLowerCase("pt-BR");
  const role = z.enum(UNIT_ROLES).safeParse(params.papel).data;
  const status = z.enum(["active", "pending", "expired", "cancelled"]).safeParse(params.situacao).data;
  const entries = result?.filter((entry) =>
    (!role || entry.role === role) && (!status || entry.status === status) &&
    (!searchTerm || [entry.name, entry.email, entry.entry_id].some((value) =>
      value?.toLocaleLowerCase("pt-BR").includes(searchTerm)))).sort((left, right) =>
    (left.name || left.email || left.entry_id).localeCompare(right.name || right.email || right.entry_id, "pt-BR"));

  return (
    <div className="dashboard-page">
      <div>
        <Button variant="ghost" render={<Link href={"/unidades?unidade=" + unit.id} />}>
          <ArrowLeft aria-hidden="true" /> Empresas e unidades
        </Button>
      </div>
      <div className="dashboard-page-heading">
        <div>
          <h1>Usuários e acessos</h1>
          <p className="dashboard-subtitle">{unit.workspace_organizations.name} · {unit.name}</p>
        </div>
        {result && (
          <UnitAccessDialog triggerVariant="default" trigger={<><UserPlus aria-hidden="true" /> Convidar usuário</>}
            title="Convidar para a unidade" description="Escolha o papel que a pessoa receberá depois de aceitar o convite por e-mail.">
            <UnitInviteForm roles={inviteRoles} defaultRole={ROLE_LABELS[DEFAULT_UNIT_INVITE_ROLE]}
              action={manageUnitAccess.bind(null, { command: "invite", unitId: unit.id })} />
          </UnitAccessDialog>
        )}
      </div>
      <UnitAccessPrivileges owner={owner} />
      <Card>
        <CardHeader>
          <CardTitle><h2>Acessos da unidade</h2></CardTitle>
          <CardDescription>O papel define as permissões. A situação indica se o vínculo está ativo ou se o convite aguarda aceite, venceu ou foi cancelado.</CardDescription>
        </CardHeader>
          <CardContent className="space-y-5">
            <form action="/usuarios" className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(10rem,2fr)_minmax(8rem,2fr)_1fr_1fr_auto]">
              <Field><FieldLabel htmlFor="access-query">Buscar pessoa</FieldLabel>
                <Input id="access-query" name="busca" defaultValue={query} placeholder="Nome ou e-mail" maxLength={120} />
              </Field>
              <Field><FieldLabel htmlFor="access-unit">Unidade</FieldLabel>
                <NativeSelect className="w-full" id="access-unit" name="unidade" defaultValue={unit.id}>
                  {units.map((item) => <NativeSelectOption key={item.id} value={item.id}>
                    {item.workspace_organizations.name} · {item.name}
                  </NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field><FieldLabel htmlFor="access-role">Papel</FieldLabel>
                <NativeSelect className="w-full" id="access-role" name="papel" defaultValue={role ?? ""}>
                  <NativeSelectOption value="">Todos</NativeSelectOption>
                  {UNIT_ROLES.map((item) => <NativeSelectOption key={item} value={item}>{ROLE_LABELS[item]}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field><FieldLabel htmlFor="access-status">Situação</FieldLabel>
                <NativeSelect className="w-full" id="access-status" name="situacao" defaultValue={status ?? ""}>
                  <NativeSelectOption value="">Todas</NativeSelectOption>
                  {Object.entries(ACCESS_STATUS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Button type="submit" variant="outline"><Search aria-hidden="true" /> Filtrar</Button>
            </form>
            {entries ? <UnitAccessTable entries={entries} owner={owner} unitId={unit.id} /> :
              <Alert variant="destructive"><AlertDescription>Não foi possível consultar os acessos.</AlertDescription></Alert>}
          </CardContent>
      </Card>
    </div>
  );
}
