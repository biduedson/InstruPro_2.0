import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, ChevronLeft, ChevronRight, Filter } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getOperationalDate } from "@/lib/operational-date";
import { formatDateLabel } from "@/types/calibration";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { WorkOrderCreateForm } from "./_components/work-order-create-form";
import { getWorkOrders, WORK_ORDER_PAGE_SIZE } from "./_lib/work-order-data";
import { priorityLabels, stateLabels, workOrderState } from "./_lib/work-order-schema";

export const metadata: Metadata = { title: "Ordens de serviço | CalibSys" };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function WorkOrdersPage({ searchParams }: Props) {
  const [params, scopes] = await Promise.all([searchParams, getInstrumentScopes()]);
  const requested = z.uuid().optional().safeParse(params.unidade);
  if (!requested.success) notFound();
  const scope = requested.data ? scopes?.find((unit) => unit.id === requested.data) : scopes?.[0];
  if (requested.data && scopes && !scope) notFound();
  const state = workOrderState.safeParse(params.estado).data;
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(params.pagina);
  const result = scope ? await getWorkOrders(scope.id, state, page) : null;
  const pages = Math.max(1, Math.ceil((result?.count ?? 0) / WORK_ORDER_PAGE_SIZE));
  const today = getOperationalDate();
  function pageLink(number: number): string {
    const query = new URLSearchParams({ unidade: scope?.id ?? "", pagina: String(number) });
    if (state) query.set("estado", state);
    return "/ordens-servico?" + query;
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div><h1>Ordens de serviço</h1><p className="dashboard-subtitle">Acompanhe as calibrações solicitadas, os prazos e as aprovações.</p></div>
        <Button variant="outline" render={<Link href={scope ? "/planejamento?unidade=" + scope.id : "/planejamento"} />}>
          <ArrowLeft aria-hidden="true" /> Planejamento
        </Button>
      </div>
      {!!scopes?.length && <nav aria-label="Unidades" className="flex flex-wrap gap-2">
        {scopes.map((unit) => <Button key={unit.id} variant={unit.id === scope?.id ? "secondary" : "outline"}
          render={<Link href={"/ordens-servico?unidade=" + unit.id} aria-current={unit.id === scope?.id ? "page" : undefined} />}>
          <Building2 aria-hidden="true" /> {unit.company} · {unit.name}
        </Button>)}
      </nav>}
      {scope?.canEdit && <WorkOrderCreateForm key={scope.id} unitId={scope.id} today={today} />}
      {scope && <form method="get" action="/ordens-servico" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="unidade" value={scope.id} />
        <label className="grid gap-1 text-sm">Estado
          <select key={state ?? "all"} name="estado" defaultValue={state ?? ""} className="instrument-filter-select">
            <option value="">Todos</option>
            {workOrderState.options.map((option) => <option key={option} value={option}>{stateLabels[option]}</option>)}
          </select>
        </label>
        <Button type="submit"><Filter aria-hidden="true" /> Filtrar</Button>
      </form>}
      {!scope ? <p>Nenhuma unidade disponível para sua conta.</p>
        : !result ? <p role="alert">Não foi possível consultar as ordens.</p>
        : result.items.length ? <div className="dashboard-table-frame">
          <div className="dashboard-table-scroll">
            <table className="dashboard-table">
              <thead><tr><th scope="col">Ordem</th><th scope="col">Instrumento</th><th scope="col">Executor</th>
                <th scope="col">Prioridade</th><th scope="col">Prazo</th><th scope="col">Estado</th></tr></thead>
              <tbody>
                {result.items.map((item) => <tr key={item.id}>
                  <td><Link className="dashboard-tag" href={"/ordens-servico/" + item.id}>OS {item.number} · {item.title}</Link></td>
                  <td>{item.instrument_tag}</td><td>{item.executor_name ?? "A definir"}</td><td>{priorityLabels[item.priority]}</td>
                  <td>{formatDateLabel(item.due_on)}{item.due_on < today && item.state !== "completed" && item.state !== "canceled"
                    && <span className="ml-2 dashboard-status dashboard-status-danger">Em atraso</span>}</td>
                  <td>{stateLabels[item.state]}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div> : <p>Nenhuma ordem nesta página.</p>}
      {scope && (pages > 1 || page > 1) && <nav aria-label="Páginas de ordens" className="flex flex-wrap items-center gap-2">
        {page > 1 && <Button variant="outline" render={<Link href={pageLink(page > pages ? pages : page - 1)} />}>
          <ChevronLeft aria-hidden="true" /> Anterior
        </Button>}
        <span className="text-sm">Página {page} de {pages}</span>
        {page < pages && <Button variant="outline" render={<Link href={pageLink(page + 1)} />}>
          Próxima <ChevronRight aria-hidden="true" />
        </Button>}
      </nav>}
    </div>
  );
}
