import Link from "next/link";
import { formatDateLabel } from "@/types/calibration";
import type { NonconformityInsights } from "../_lib/nonconformity-insights";

type Props = { data: NonconformityInsights; unitId: string };
const dimensions = [
  { key: "model", label: "Modelo" },
  { key: "manufacturer", label: "Fabricante" },
  { key: "area", label: "Área" },
] as const;
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const measurement = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 7 });
const tableClass = "w-full min-w-max text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_tr]:border-b [&_tr]:border-border";

export function NonconformityInsightsTables({ data, unitId }: Props) {
  const certificates = "/certificados?unidade=" + unitId + "&id=";

  return (
    <div className="space-y-6">
      <section className="space-y-2" aria-labelledby="failures-title">
        <h2 id="failures-title" className="text-lg font-semibold">Reprovações por categoria</h2>
        <p className="text-sm text-muted-foreground">
          {data.failed} de {data.released} calibrações liberadas foram reprovadas.
          {data.released > 0 && " Taxa no período: " + percent.format(data.failed / data.released) + "."}
          {" Modelo, fabricante e área vêm do cadastro registrado na calibração."}
        </p>
        {data.released > 0 && <div className="grid gap-3 xl:grid-cols-3">
          {dimensions.map(({ key, label }) => <div key={key} className="overflow-x-auto rounded-md border">
            <table className={tableClass}>
              <caption className="px-3 pt-3 text-left font-semibold">{label}</caption>
              <thead><tr><th scope="col">Categoria</th><th scope="col">Liberadas</th><th scope="col">Reprovadas</th><th scope="col">Taxa</th></tr></thead>
              <tbody>
                {data.breakdown.filter((row) => row.kind === key).map((row) => <tr key={row.label ?? ""}>
                  <td>{row.label ?? "Sem registro"}</td><td>{row.total}</td><td>{row.failed}</td>
                  <td>{percent.format(row.failed / row.total)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>)}
        </div>}
      </section>
      <section className="space-y-2" aria-labelledby="recurrence-title">
        <h2 id="recurrence-title" className="text-lg font-semibold">Reincidência</h2>
        <p className="text-sm text-muted-foreground">Instrumentos com duas ou mais não conformidades no período, incluindo casos encerrados.</p>
        {data.recurrences.length ? <div className="overflow-x-auto rounded-md border">
          <table className={tableClass} aria-labelledby="recurrence-title">
            <thead><tr><th scope="col">Instrumento</th><th scope="col">Ocorrências</th><th scope="col">Última reprovação</th></tr></thead>
            <tbody>
              {data.recurrences.map((row) => <tr key={row.instrument_id}>
                <td><Link className="underline" href={"/instrumentos/" + row.instrument_id}>{row.tag}</Link></td>
                <td>{row.total}</td><td>{formatDateLabel(row.last_failure)}</td>
              </tr>)}
            </tbody>
          </table>
        </div> : <p className="text-sm">Nenhum instrumento atingiu duas ocorrências no período.</p>}
      </section>
      <section className="space-y-2" aria-labelledby="drift-title">
        <h2 id="drift-title" className="text-lg font-semibold">Deriva observada</h2>
        <p className="text-sm text-muted-foreground">
          A tabela mostra a maior variação do erro médio entre calibrações consecutivas de cada instrumento.
          Compara o As Found atual ao As Left anterior ou ao As Found anterior quando ele for o único disponível.
          A comparação exige mesma unidade de medida, faixa, variável e procedimento, com referência e ciclo em comum.
        </p>
        {data.drift.length > 0 ? <>
          <p className="text-sm text-muted-foreground">
            {data.drift.length} de {data.drift_total} comparações, da mais recente para a mais antiga.
          </p>
          <div className="overflow-x-auto rounded-md border">
            <table className={tableClass} aria-labelledby="drift-title">
              <thead><tr><th scope="col">Instrumento</th><th scope="col">Anterior</th><th scope="col">Atual</th>
                <th scope="col">Referência e ciclo</th><th scope="col">Erro anterior</th><th scope="col">Erro atual</th>
                <th scope="col">Variação</th><th scope="col">Pontos comparados</th></tr></thead>
              <tbody>
                {data.drift.map((row) => <tr key={row.calibration_id}>
                  <td>{row.tag ?? "Sem registro"}</td>
                  <td><Link className="underline" href={certificates + row.previous_calibration_id}>{formatDateLabel(row.previous_date)}</Link></td>
                  <td><Link className="underline" href={certificates + row.calibration_id}>{formatDateLabel(row.current_date)}</Link></td>
                  <td>{measurement.format(row.reference)} {row.unit} · {row.cycle}</td>
                  <td>{measurement.format(row.previous_error)} {row.unit}</td>
                  <td>{measurement.format(row.current_error)} {row.unit}</td>
                  <td>{measurement.format(row.delta)} {row.unit}</td><td>{row.comparable_points}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </> : <p className="text-sm">Nenhum par de calibrações consecutivas tem pontos comparáveis no período.</p>}
      </section>
    </div>
  );
}
