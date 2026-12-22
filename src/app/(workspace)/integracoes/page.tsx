import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { IntegrationCredentialForm } from "./_components/integration-credential-form";
import { IntegrationRecords } from "./_components/integration-records";
import { getIntegrationManagement } from "./_lib/integration-management-data";

export const metadata: Metadata = { title: "Integrações | CalibSys" };
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function IntegrationsPage({ searchParams }: Props) {
  const [query, scopes] = await Promise.all([
    searchParams,
    getInstrumentScopes("/integracoes"),
  ]);
  const target = z.uuid().optional().safeParse(query.unidade);
  if (!target.success) notFound();
  const managed = scopes?.filter((scope) => scope.canManage) ?? [];
  const scope = target.data
    ? managed.find((item) => item.id === target.data)
    : managed[0];
  if (target.data && !scope) notFound();
  const data = scope ? await getIntegrationManagement(scope.id) : null;

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Integrações</h1>
          <p className="dashboard-subtitle">
            Gerencie as credenciais e chamadas da API de leitura por unidade.
          </p>
        </div>
      </div>
      {!scope ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>
              A gestão da API está disponível para administradores de unidade.
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <nav
            className="flex flex-wrap gap-2"
            aria-label="Unidades administradas"
          >
            {managed.map((unit) => (
              <Button
                key={unit.id}
                variant={unit.id === scope.id ? "secondary" : "outline"}
                render={
                  <Link
                    href={"/integracoes?unidade=" + unit.id}
                    aria-current={unit.id === scope.id ? "page" : undefined}
                  />
                }
              >
                <Building2 aria-hidden="true" /> {unit.company} · {unit.name}
              </Button>
            ))}
          </nav>
          <p className="text-sm text-muted-foreground">
            Use <code>/api/v1/integracoes</code> com o cabeçalho{" "}
            <code>Authorization: Bearer</code> e a chave da unidade.
          </p>
          {data ? (
            <>
              <IntegrationCredentialForm unitId={scope.id} key={scope.id} />
              <IntegrationRecords
                unitId={scope.id}
                credentials={data.credentials}
                calls={data.calls}
                asOf={data.asOf}
              />
            </>
          ) : (
            <Alert variant="destructive">
              <AlertDescription>
                Não foi possível carregar as credenciais e o histórico da
                unidade.
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
