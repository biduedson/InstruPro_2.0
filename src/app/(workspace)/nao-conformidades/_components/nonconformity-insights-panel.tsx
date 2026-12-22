import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  defaultInsightsPeriod,
  getNonconformityInsights,
  isValidInsightsPeriod,
} from "../_lib/nonconformity-insights";
import { NonconformityInsightsTables } from "./nonconformity-insights-tables";

type Props = {
  unitId: string;
  instrumentId?: string;
  start?: string;
  end?: string;
};

export async function NonconformityInsightsPanel({
  unitId,
  instrumentId,
  start,
  end,
}: Props) {
  const defaults = defaultInsightsPeriod();
  const period = { start: start ?? defaults.start, end: end ?? defaults.end };
  const valid = isValidInsightsPeriod(period);
  const data = valid
    ? await getNonconformityInsights(unitId, period, instrumentId)
    : null;

  return (
    <div className="space-y-5">
      <Card className="px-4">
        <form
          method="get"
          aria-label="Período da análise"
          className="flex flex-wrap items-end gap-3"
        >
          <input type="hidden" name="unidade" value={unitId} />
          <input type="hidden" name="estado" value="analise" />
          {instrumentId && (
            <input type="hidden" name="instrumento" value={instrumentId} />
          )}
          <Field className="w-auto gap-2">
            <FieldLabel htmlFor="nonconformity-de">De</FieldLabel>
            <Input
              id="nonconformity-de"
              type="date"
              name="de"
              defaultValue={period.start}
              min="0001-01-01"
              required
            />
          </Field>
          <Field className="w-auto gap-2">
            <FieldLabel htmlFor="nonconformity-ate">Até</FieldLabel>
            <Input
              id="nonconformity-ate"
              type="date"
              name="ate"
              defaultValue={period.end}
              min="0001-01-01"
              required
            />
          </Field>
          <Button type="submit">
            <Filter aria-hidden="true" /> Aplicar período
          </Button>
        </form>
      </Card>
      {data ? (
        <NonconformityInsightsTables data={data} unitId={unitId} />
      ) : (
        <Alert variant="destructive">
          <AlertDescription>
            {valid
              ? "Não foi possível carregar a análise."
              : "Informe datas válidas. A data inicial deve ser anterior ou igual à final."}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
