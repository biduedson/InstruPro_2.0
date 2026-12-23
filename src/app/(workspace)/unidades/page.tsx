import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, ScrollText } from "lucide-react";
import { z } from "zod";
import { getUserProfile } from "@/lib/profile";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { changeUnitDirectory } from "./_actions/unit-directory-actions";
import { WorkspaceUnitDetails } from "./_components/workspace-unit-details";
import {
  getUnitDirectory,
  getUnitManagementRole,
} from "./_lib/unit-directory-data";

export const metadata: Metadata = { title: "Empresas e unidades | CalibSys" };

type Props = { searchParams: Promise<{ unidade?: string | string[] }> };

export default async function WorkspaceUnitsPage({ searchParams }: Props) {
  const [directory, profile, params] = await Promise.all([
    getUnitDirectory(),
    getUserProfile(),
    searchParams,
  ]);
  const requested = z.uuid().safeParse(params.unidade);
  const selected = requested.success
    ? directory?.units?.find((unit) => unit.id === requested.data)
    : directory?.units?.[0];

  if (params.unidade !== undefined && (!requested.success || !selected))
    notFound();
  const canAudit =
    selected &&
    directory &&
    (getUnitManagementRole(selected, directory.accountId) ||
      selected.workspace_unit_members.some(
        (member) =>
          member.account_id === directory.accountId &&
          member.accepted_at !== null &&
          member.role === "auditor",
      ));

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Empresas e unidades</h1>
          <p className="dashboard-subtitle">
            Gerencie os vínculos de acesso e abra o inventário de cada unidade.
          </p>
        </div>
      </div>
      {canAudit && (
        <div>
          <Button
            variant="outline"
            render={<Link href={"/auditoria?unidade=" + selected.id} />}
          >
            <ScrollText aria-hidden="true" /> Auditoria
          </Button>
        </div>
      )}
      {directory && (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-sm">
              Os convites das unidades são enviados ao e-mail da sua conta.
            </p>
            <nav
              aria-label="Unidades disponíveis"
              className="flex flex-wrap gap-2"
            >
              {directory.units?.map((unit) => (
                <Button
                  key={unit.id}
                  variant={unit.id === selected?.id ? "secondary" : "outline"}
                  className="h-auto min-h-10 max-w-full whitespace-normal break-words text-left"
                  render={
                    <Link
                      href={"/unidades?unidade=" + unit.id}
                      aria-current={
                        unit.id === selected?.id ? "page" : undefined
                      }
                    />
                  }
                >
                  <Building2 aria-hidden="true" />{" "}
                  {unit.workspace_organizations.name} · {unit.name}
                </Button>
              ))}
            </nav>
            {directory.units?.length === 0 && (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>
                    Sua conta ainda não tem unidades ou convites.
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>
      )}
      {!directory?.units && (
        <Alert variant="destructive">
          <AlertDescription>
            Não foi possível consultar as unidades.
          </AlertDescription>
        </Alert>
      )}
      {requested.success && directory?.units && !selected && (
        <Alert variant="destructive">
          <AlertDescription>
            Unidade indisponível para sua conta.
          </AlertDescription>
        </Alert>
      )}
      {selected && directory && (
        <WorkspaceUnitDetails
          key={selected.id}
          unit={selected}
          accountId={directory.accountId}
        />
      )}
      {profile?.role === "admin" && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Cadastrar empresa</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <RecordForm
              idPrefix="organization"
              submitLabel="Criar empresa e unidade"
              action={changeUnitDirectory.bind(null, {
                command: "createOrganization",
              })}
              fields={[
                {
                  name: "organization",
                  label: "Nome da empresa",
                  maxLength: 120,
                },
                {
                  name: "name",
                  label: "Nome da primeira unidade",
                  maxLength: 120,
                },
              ]}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
