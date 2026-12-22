import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import Link from "next/link";
import { formatDateLabel } from "@/types/calibration";
import type { NonconformityInsights } from "../_lib/nonconformity-insights";

type Props = { data: NonconformityInsights; unitId: string };
const dimensions = [
  { key: "model", label: "Modelo" },
  { key: "manufacturer", label: "Fabricante" },
  { key: "area", label: "Área" },
] as const;
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const measurement = new Intl.NumberFormat("pt-BR", {
  maximumSignificantDigits: 7,
});

export function NonconformityInsightsTables({ data, unitId }: Props) {
  const certificates = "/certificados?unidade=" + unitId + "&id=";

  return (
    <div className="space-y-6">
      <Card role="region" aria-labelledby="failures-title">
        <CardHeader>
          <CardTitle>
            <h2 id="failures-title">Reprovações por categoria</h2>
          </CardTitle>
          <CardDescription>
            {data.failed} de {data.released} calibrações liberadas foram
            reprovadas.
            {data.released > 0 &&
              " Taxa no período: " +
                percent.format(data.failed / data.released) +
                "."}
            {
              " Modelo, fabricante e área vêm do cadastro registrado na calibração."
            }
          </CardDescription>
        </CardHeader>
        <CardContent className="min-w-0 space-y-2">
          {data.released > 0 ? (
            <div className="grid gap-3 xl:grid-cols-3">
              {dimensions.map(({ key, label }) => (
                <div key={key} className="min-w-0 rounded-md border">
                  <Table>
                    <TableCaption className="mt-0 caption-top border-b px-3 py-2 text-left font-medium text-foreground">
                      {label}
                    </TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">Categoria</TableHead>
                        <TableHead scope="col">Liberadas</TableHead>
                        <TableHead scope="col">Reprovadas</TableHead>
                        <TableHead scope="col">Taxa</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.breakdown
                        .filter((row) => row.kind === key)
                        .map((row) => (
                          <TableRow key={row.label ?? ""}>
                            <TableCell>{row.label ?? "Sem registro"}</TableCell>
                            <TableCell>{row.total}</TableCell>
                            <TableCell>{row.failed}</TableCell>
                            <TableCell>
                              {percent.format(row.failed / row.total)}
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              ))}
            </div>
          ) : (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>Nenhuma calibração liberada no período.</EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
      <Card role="region" aria-labelledby="recurrence-title">
        <CardHeader>
          <CardTitle>
            <h2 id="recurrence-title">Reincidência</h2>
          </CardTitle>
          <CardDescription>
            Instrumentos com duas ou mais não conformidades no período,
            incluindo casos encerrados.
          </CardDescription>
        </CardHeader>
        <CardContent className="min-w-0 space-y-2">
          {data.recurrences.length ? (
            <div className="min-w-0 rounded-md border">
              <Table aria-labelledby="recurrence-title">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Instrumento</TableHead>
                    <TableHead scope="col">Ocorrências</TableHead>
                    <TableHead scope="col">Última reprovação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recurrences.map((row) => (
                    <TableRow key={row.instrument_id}>
                      <TableCell>
                        <Link
                          className="underline"
                          href={"/instrumentos/" + row.instrument_id}
                        >
                          {row.tag}
                        </Link>
                      </TableCell>
                      <TableCell>{row.total}</TableCell>
                      <TableCell>{formatDateLabel(row.last_failure)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>
                  Nenhum instrumento atingiu duas ocorrências no período.
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
      <Card role="region" aria-labelledby="drift-title">
        <CardHeader>
          <CardTitle>
            <h2 id="drift-title">Deriva observada</h2>
          </CardTitle>
          <CardDescription>
            A tabela mostra a maior variação do erro médio entre calibrações
            consecutivas de cada instrumento. Compara o As Found atual ao As
            Left anterior ou ao As Found anterior quando ele for o único
            disponível. A comparação exige mesma unidade de medida, faixa,
            variável e procedimento, com referência e ciclo em comum.
          </CardDescription>
        </CardHeader>
        <CardContent className="min-w-0 space-y-2">
          {data.drift.length > 0 ? (
            <>
              <p className="text-sm text-muted-foreground">
                {data.drift.length} de {data.drift_total} comparações, da mais
                recente para a mais antiga.
              </p>
              <div className="min-w-0 rounded-md border">
                <Table aria-labelledby="drift-title">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Instrumento</TableHead>
                      <TableHead scope="col">Anterior</TableHead>
                      <TableHead scope="col">Atual</TableHead>
                      <TableHead scope="col">Referência e ciclo</TableHead>
                      <TableHead scope="col">Erro anterior</TableHead>
                      <TableHead scope="col">Erro atual</TableHead>
                      <TableHead scope="col">Variação</TableHead>
                      <TableHead scope="col">Pontos comparados</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.drift.map((row) => (
                      <TableRow key={row.calibration_id}>
                        <TableCell>{row.tag ?? "Sem registro"}</TableCell>
                        <TableCell>
                          <Link
                            className="underline"
                            href={certificates + row.previous_calibration_id}
                          >
                            {formatDateLabel(row.previous_date)}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Link
                            className="underline"
                            href={certificates + row.calibration_id}
                          >
                            {formatDateLabel(row.current_date)}
                          </Link>
                        </TableCell>
                        <TableCell>
                          {measurement.format(row.reference)} {row.unit} ·{" "}
                          {row.cycle}
                        </TableCell>
                        <TableCell>
                          {measurement.format(row.previous_error)} {row.unit}
                        </TableCell>
                        <TableCell>
                          {measurement.format(row.current_error)} {row.unit}
                        </TableCell>
                        <TableCell>
                          {measurement.format(row.delta)} {row.unit}
                        </TableCell>
                        <TableCell>{row.comparable_points}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>
                  Nenhum par de calibrações consecutivas tem pontos comparáveis
                  no período.
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
