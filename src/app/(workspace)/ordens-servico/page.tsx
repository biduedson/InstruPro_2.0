import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Field, FieldLabel } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getOperationalDate } from "@/lib/operational-date";
import { formatDateLabel } from "@/types/calibration";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { WorkOrderCreateForm } from "./_components/work-order-create-form";
import { getWorkOrders, WORK_ORDER_PAGE_SIZE } from "./_lib/work-order-data";
import {
  priorityLabels,
  stateLabels,
  workOrderState,
} from "./_lib/work-order-schema";

export const metadata: Metadata = { title: "Ordens de serviço | CalibSys" };
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function WorkOrdersPage({ searchParams }: Props) {
  const [params, scopes] = await Promise.all([
    searchParams,
    getInstrumentScopes("/ordens-servico"),
  ]);
  const requested = z.uuid().optional().safeParse(params.unidade);
  if (!requested.success) notFound();
  const scope = requested.data
    ? scopes?.find((unit) => unit.id === requested.data)
    : scopes?.[0];
  if (requested.data && scopes && !scope) notFound();
  const state = workOrderState.safeParse(params.estado).data;
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
    .catch(1)
    .parse(params.pagina);
  const result = scope ? await getWorkOrders(scope.id, state, page) : null;
  const pages = Math.max(
    1,
    Math.ceil((result?.count ?? 0) / WORK_ORDER_PAGE_SIZE),
  );
  const today = getOperationalDate();
  function pageLink(number: number): string {
    const query = new URLSearchParams({
      unidade: scope?.id ?? "",
      pagina: String(number),
    });
    if (state) query.set("estado", state);
    return "/ordens-servico?" + query;
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Ordens de serviço</h1>
          <p className="dashboard-subtitle">
            Acompanhe as calibrações solicitadas, os prazos e as aprovações.
          </p>
        </div>
        <Button
          variant="outline"
          render={
            <Link
              href={
                scope ? "/planejamento?unidade=" + scope.id : "/planejamento"
              }
            />
          }
        >
          <ArrowLeft aria-hidden="true" /> Planejamento
        </Button>
      </div>
      {!!scopes?.length && (
        <nav aria-label="Unidades" className="flex flex-wrap gap-2">
          {scopes.map((unit) => (
            <Button
              key={unit.id}
              variant={unit.id === scope?.id ? "secondary" : "outline"}
              render={
                <Link
                  href={"/ordens-servico?unidade=" + unit.id}
                  aria-current={unit.id === scope?.id ? "page" : undefined}
                />
              }
            >
              <Building2 aria-hidden="true" /> {unit.company} · {unit.name}
            </Button>
          ))}
        </nav>
      )}
      {scope?.canEdit && (
        <WorkOrderCreateForm key={scope.id} unitId={scope.id} today={today} />
      )}
      {scope && (
        <Card className="px-4">
          <form
            method="get"
            action="/ordens-servico"
            aria-label="Filtros de ordens"
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="unidade" value={scope.id} />
            <Field className="min-w-0 gap-2">
              <FieldLabel htmlFor="work-order-estado">Estado</FieldLabel>
              <NativeSelect
                id="work-order-estado"
                key={state ?? "all"}
                name="estado"
                defaultValue={state ?? ""}
                className="w-full"
              >
                <NativeSelectOption value="">Todos</NativeSelectOption>
                {workOrderState.options.map((option) => (
                  <NativeSelectOption key={option} value={option}>
                    {stateLabels[option]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Button type="submit">
              <Filter aria-hidden="true" /> Filtrar
            </Button>
          </form>
        </Card>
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
            Não foi possível consultar as ordens.
          </AlertDescription>
        </Alert>
      ) : result.items.length ? (
        <Card>
          <CardContent>
            <Table aria-label="Ordens da unidade">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Ordem</TableHead>
                  <TableHead scope="col">Instrumento</TableHead>
                  <TableHead scope="col">Executor</TableHead>
                  <TableHead scope="col">Prioridade</TableHead>
                  <TableHead scope="col">Prazo</TableHead>
                  <TableHead scope="col">Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Link
                        className="font-medium text-primary underline-offset-4 hover:underline"
                        href={"/ordens-servico/" + item.id}
                      >
                        OS {item.number} · {item.title}
                      </Link>
                    </TableCell>
                    <TableCell>{item.instrument_tag}</TableCell>
                    <TableCell>{item.executor_name ?? "A definir"}</TableCell>
                    <TableCell>{priorityLabels[item.priority]}</TableCell>
                    <TableCell>
                      {formatDateLabel(item.due_on)}
                      {item.due_on < today &&
                        item.state !== "completed" &&
                        item.state !== "canceled" && (
                          <Badge variant="destructive" className="ml-2">
                            Em atraso
                          </Badge>
                        )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          item.state === "completed" ? "secondary" : "outline"
                        }
                      >
                        {stateLabels[item.state]}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Nenhuma ordem nesta página.</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
      {scope && (pages > 1 || page > 1) && (
        <nav
          aria-label="Páginas de ordens"
          className="flex flex-wrap items-center gap-2"
        >
          {page > 1 && (
            <Button
              variant="outline"
              render={<Link href={pageLink(page > pages ? pages : page - 1)} />}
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
              render={<Link href={pageLink(page + 1)} />}
            >
              Próxima <ChevronRight aria-hidden="true" />
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
