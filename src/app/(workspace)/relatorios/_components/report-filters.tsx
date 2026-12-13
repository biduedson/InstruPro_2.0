import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INSTRUMENT_CRITICALITIES } from "@/types/calibration";
import type { InstrumentScope } from "../../instrumentos/_lib/instrument-scopes";
import { stateLabels, workOrderState } from "../../ordens-servico/_lib/work-order-schema";
import { reportLabels, REPORT_FILE_KEYS, usesCalibrationHistory, type ReportSelection } from "../_lib/report-selection";

type Props = { values: ReportSelection; scopes: InstrumentScope[]; areas: string[]; variables: string[] };

export function ReportFilters({ values, scopes, areas, variables }: Props) {
  const history = usesCalibrationHistory(values.relatorio);
  const dateLabel = history ? "Execução" : "Vencimento";
  const dateStyle = "rounded-md border border-input bg-background px-3 py-2 text-sm";

  return (
    <form action="/relatorios" method="get" className="dashboard-panel grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filtros do relatório">
      <label className="grid gap-1 text-sm">Inventário
        <select name="unidade" defaultValue={values.unidade} className="instrument-filter-select">
          <option value="">Pessoal</option>
          {scopes.map((scope) => <option key={scope.id} value={scope.id}>{scope.company} · {scope.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Relatório
        <select name="relatorio" defaultValue={values.relatorio} className="instrument-filter-select">
          {REPORT_FILE_KEYS.map((key) => <option key={key} value={key}>{reportLabels[key]}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">{dateLabel} de
        <input name="de" type="date" defaultValue={values.de} min="0001-01-01" className={dateStyle} />
      </label>
      <label className="grid gap-1 text-sm">{dateLabel} até
        <input name="ate" type="date" defaultValue={values.ate} min="0001-01-01" className={dateStyle} />
      </label>
      <label className="grid gap-1 text-sm">Área
        <select name="area" defaultValue={values.area} className="instrument-filter-select">
          <option value="">Todas</option>
          {areas.map((area) => <option key={area}>{area}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Variável
        <select name="variavel" defaultValue={values.variavel} className="instrument-filter-select">
          <option value="">Todas</option>
          {variables.map((variable) => <option key={variable}>{variable}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Criticidade
        <select name="criticidade" defaultValue={values.criticidade} className="instrument-filter-select">
          <option value="">Todas</option><option value="sem">Sem criticidade registrada</option>
          {INSTRUMENT_CRITICALITIES.map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
      {history && <label className="grid gap-1 text-sm">Resultado
        <select name="resultado" defaultValue={values.resultado} className="instrument-filter-select">
          <option value="">Todos</option><option>Aprovado</option><option>Reprovado</option>
        </select>
      </label>}
      {values.relatorio === "ordens-servico" && <label className="grid gap-1 text-sm">Estado da ordem
        <select name="estado" defaultValue={values.estado} className="instrument-filter-select">
          <option value="">Todos</option>
          {workOrderState.options.map((status) => <option key={status} value={status}>{stateLabels[status]}</option>)}
        </select>
      </label>}
      <div className="self-end"><Button type="submit"><Filter aria-hidden="true" /> Aplicar filtros</Button></div>
    </form>
  );
}
