import Link from "next/link";
import { Filter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CALIBRATION_STATUSES, CALIBRATION_VARIABLES, INSTRUMENT_CRITICALITIES } from "@/types/calibration";
import type { PlanningParams } from "../_lib/planning-calendar";

type Props = { params: PlanningParams & { mes: string }; areas: string[]; unitId?: string; resetHref: string };
const control = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline focus-visible:outline-ring";

export function PlanningFilters({ params, areas, unitId, resetHref }: Props) {
  return (
    <form action="/planejamento" method="get" className="dashboard-panel flex flex-wrap items-end gap-3" aria-label="Filtros do planejamento">
      {unitId && <input type="hidden" name="unidade" value={unitId} />}
      <input type="hidden" name="visao" value={params.visao} />
      <label className="grid min-w-40 flex-1 gap-1 text-sm">Buscar instrumento
        <span className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input className={control + " pl-9"} type="search" name="q" defaultValue={params.q} placeholder="TAG, descrição ou local" />
        </span>
      </label>
      <label className="grid gap-1 text-sm">Área
        <select className={control} name="area" defaultValue={params.area}>
          <option value="">Todas</option>
          {areas.map((area) => <option key={area}>{area}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Criticidade
        <select className={control} name="criticality" defaultValue={params.criticality}>
          <option value="">Todas</option>
          {INSTRUMENT_CRITICALITIES.map((item) => <option key={item}>{item}</option>)}
          <option value="sem">Sem criticidade</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm">Variável
        <select className={control} name="variable" defaultValue={params.variable}>
          <option value="">Todas</option>
          {params.variable && !CALIBRATION_VARIABLES.some((item) => item === params.variable) &&
            <option>{params.variable}</option>}
          {CALIBRATION_VARIABLES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Situação
        <select className={control} name="status" defaultValue={params.status}>
          <option value="">Todas</option>
          {CALIBRATION_STATUSES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      {params.visao === "calendario" ? <label className="grid gap-1 text-sm">Mês
        <input className={control} name="mes" type="month" defaultValue={params.mes} min="0001-01" max="9999-12" required />
      </label> : <input type="hidden" name="mes" value={params.mes} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit"><Filter aria-hidden="true" /> Filtrar</Button>
        <Button variant="outline" render={<Link href={resetHref} />}><X aria-hidden="true" /> Limpar</Button>
      </div>
    </form>
  );
}
