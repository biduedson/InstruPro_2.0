import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  History,
} from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { AlertConfiguration } from "./_components/alert-configuration";
import { AlertDeliveryTable } from "./_components/alert-delivery-table";
import { alertPageSize, getAlertDeliveries } from "./_lib/alert-data";

export const metadata: Metadata = { title: "Alertas de calibração | CalibSys" };
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function alertsHref(unitId: string, history = false, page = 1): string {
  const query = new URLSearchParams({ unidade: unitId });
  if (history) query.set("visao", "entregas");
  if (page > 1) query.set("pagina", String(page));
  return "/alertas?" + query;
}

export default async function AlertsPage({ searchParams }: Props) {
  const [params, scopes] = await Promise.all([
    searchParams,
    getInstrumentScopes("/alertas"),
  ]);
  const requested = z.uuid().optional().safeParse(params.unidade);
  if (!requested.success) notFound();
  const scope = requested.data
    ? scopes?.find((unit) => unit.id === requested.data)
    : scopes?.[0];
  if (requested.data && scopes && !scope) notFound();
  const history = !!scope?.canManage && params.visao === "entregas";
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
    .catch(1)
    .parse(params.pagina);
  const result = scope
    ? await getAlertDeliveries(scope.id, history, page)
    : null;
  const pages = Math.max(1, Math.ceil((result?.count ?? 0) / alertPageSize));

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Alertas de calibração</h1>
          <p className="dashboard-subtitle">
            Avisos de vencimento e escalonamento por unidade.
          </p>
        </div>
      </div>
      {!!scopes?.length && (
        <nav className="flex flex-wrap gap-2" aria-label="Unidades">
          {scopes.map((unit) => (
            <Button
              key={unit.id}
              variant={unit.id === scope?.id ? "secondary" : "outline"}
              render={
                <Link
                  href={alertsHref(unit.id, history && unit.canManage)}
                  aria-current={unit.id === scope?.id ? "page" : undefined}
                />
              }
            >
              <Building2 aria-hidden="true" /> {unit.company} · {unit.name}
            </Button>
          ))}
        </nav>
      )}
      {scope?.canManage && (
        <>
          <AlertConfiguration key={scope.id} unitId={scope.id} />
          <nav className="flex flex-wrap gap-2" aria-label="Visão de alertas">
            <Button
              variant={history ? "outline" : "secondary"}
              render={
                <Link
                  href={alertsHref(scope.id)}
                  aria-current={history ? undefined : "page"}
                />
              }
            >
              <Bell aria-hidden="true" /> Minha caixa
            </Button>
            <Button
              variant={history ? "secondary" : "outline"}
              render={
                <Link
                  href={alertsHref(scope.id, true)}
                  aria-current={history ? "page" : undefined}
                />
              }
            >
              <History aria-hidden="true" /> Entregas da unidade
            </Button>
          </nav>
        </>
      )}
      {!scope ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Nenhuma unidade disponível para sua conta.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : !result ? (
        <Alert variant="destructive">
          <AlertDescription>
            Não foi possível carregar os alertas.
          </AlertDescription>
        </Alert>
      ) : !result.items.length ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>
              {history
                ? "Nenhuma entrega registrada nesta página."
                : "Nenhum alerta na sua caixa nesta página."}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <AlertDeliveryTable items={result.items} history={history} />
      )}
      {scope && (pages > 1 || page > 1) && (
        <nav
          className="flex flex-wrap items-center gap-2"
          aria-label="Páginas de alertas"
        >
          {page > 1 && (
            <Button
              variant="outline"
              render={
                <Link
                  href={alertsHref(
                    scope.id,
                    history,
                    Math.min(page - 1, pages),
                  )}
                />
              }
            >
              <ChevronLeft aria-hidden="true" /> Anterior
            </Button>
          )}
          <span className="text-sm">
            Página {page} de {pages}
          </span>
          {page < pages && (
            <Button
              variant="outline"
              render={<Link href={alertsHref(scope.id, history, page + 1)} />}
            >
              Próxima <ChevronRight aria-hidden="true" />
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
