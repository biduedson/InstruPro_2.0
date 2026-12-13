import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  defaultInsightsPeriod, getNonconformityInsights, isValidInsightsPeriod,
} from "../_lib/nonconformity-insights";
import { NonconformityInsightsTables } from "./nonconformity-insights-tables";

type Props = { unitId: string; instrumentId?: string; start?: string; end?: string };

export async function NonconformityInsightsPanel({ unitId, instrumentId, start, end }: Props) {
  const defaults = defaultInsightsPeriod();
  const period = { start: start ?? defaults.start, end: end ?? defaults.end };
  const valid = isValidInsightsPeriod(period);
  const data = valid ? await getNonconformityInsights(unitId, period, instrumentId) : null;
  const dateClass = "h-9 rounded-md border border-input bg-background px-3 focus-visible:outline focus-visible:outline-ring";

  return (
    <div className="space-y-5">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="unidade" value={unitId} />
        <input type="hidden" name="estado" value="analise" />
        {instrumentId && <input type="hidden" name="instrumento" value={instrumentId} />}
        <label className="grid gap-1 text-sm">De
          <input className={dateClass} type="date" name="de" defaultValue={period.start} min="0001-01-01" required />
        </label>
        <label className="grid gap-1 text-sm">Até
          <input className={dateClass} type="date" name="ate" defaultValue={period.end} min="0001-01-01" required />
        </label>
        <Button type="submit"><Filter aria-hidden="true" /> Aplicar período</Button>
      </form>
      {data ? <NonconformityInsightsTables data={data} unitId={unitId} />
        : <p role="alert">{valid ? "Não foi possível carregar a análise." : "Informe datas válidas. A data inicial deve ser anterior ou igual à final."}</p>}
    </div>
  );
}
