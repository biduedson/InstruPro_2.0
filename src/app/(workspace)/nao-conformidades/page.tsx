import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { NonconformityCard } from "./_components/nonconformity-card";
import { getNonconformities } from "./_lib/nonconformity-data";

export const metadata: Metadata = { title: "Não conformidades | CalibSys" };
type Props = { searchParams: Promise<{ unidade?: string; instrumento?: string; estado?: string }> };

export default async function NonconformitiesPage({ searchParams }: Props) {
  const [scopes, params] = await Promise.all([getInstrumentScopes(), searchParams]);
  const scope = params.unidade === undefined ? scopes?.[0] : scopes?.find((item) => item.id === params.unidade);
  const instrument = z.uuid().optional().safeParse(params.instrumento);
  if ((params.unidade !== undefined && !scope) || !instrument.success) notFound();
  const state = params.estado === "encerradas" ? "closed" : "open";
  const items = scope ? await getNonconformities(scope.id, state, instrument.data) : [];
  const stateLink = scope ? "/nao-conformidades?unidade=" + scope.id +
    (instrument.data ? "&instrumento=" + instrument.data : "") : "/nao-conformidades";

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div><h1>Não conformidades</h1><p className="dashboard-subtitle">Instrumentos bloqueados e avaliação de impacto.</p></div>
      </div>
      {!!scopes?.length && (
        <nav className="flex flex-wrap gap-2" aria-label="Unidades">
          {scopes.map((item) => (
            <Button key={item.id} variant={item.id === scope?.id ? "secondary" : "outline"}
              render={<Link href={"/nao-conformidades?unidade=" + item.id} aria-current={item.id === scope?.id ? "page" : undefined} />}>
              <Building2 aria-hidden="true" /> {item.company} · {item.name}
            </Button>
          ))}
        </nav>
      )}
      {scope && (
        <nav className="flex flex-wrap gap-2" aria-label="Situação da ocorrência">
          <Button variant={state === "open" ? "secondary" : "outline"} render={<Link href={stateLink} aria-current={state === "open" ? "page" : undefined} />}>
            Em aberto
          </Button>
          <Button variant={state === "closed" ? "secondary" : "outline"} render={<Link href={stateLink + "&estado=encerradas"} aria-current={state === "closed" ? "page" : undefined} />}>
            Encerradas
          </Button>
        </nav>
      )}
      {!scope ? <p>Nenhuma unidade disponível para sua conta.</p>
        : items === null ? <p role="alert">Não foi possível carregar as não conformidades.</p>
          : items.length === 0 ? <p>{state === "open" ? "Não há ocorrências em aberto." : "Não há ocorrências encerradas."}</p>
            : items.map((item) => <NonconformityCard key={item.id} item={item} unitId={scope.id} canEdit={scope.canEdit} canClose={scope.canManage} />)}
    </div>
  );
}
