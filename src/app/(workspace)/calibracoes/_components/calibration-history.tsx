import { useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { ArrowRight, ChevronDown, Search, X } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { formatDateLabel, type Instrument } from "@/types/calibration";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";

const snapshotSchema = z.object({
  tag: z.string(),
  description: z.string(),
  range_min: z.number(),
  range_max: z.number(),
  unit: z.string(),
  tolerance: z.number(),
});

type Props = {
  calibrations: CalibrationRecord[];
  instruments: Instrument[];
  workspaceUnitId?: string;
};

export function CalibrationHistory({
  calibrations,
  instruments,
  workspaceUnitId,
}: Props) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState("");
  const [month, setMonth] = useState("");
  const instrumentsById = new Map(
    instruments.map((instrument) => [instrument.id, instrument]),
  );
  const results = [
    ...new Set(calibrations.map((record) => record.result)),
  ].sort();
  const normalized = query.trim().toLocaleLowerCase("pt-BR");
  const rows = calibrations
    .map((record) => {
      const snapshot = snapshotSchema.safeParse(record.snapshot).data;
      const instrument = snapshot ?? instrumentsById.get(record.instrument_id);
      return {
        record,
        snapshot,
        instrumentLabel: instrument
          ? instrument.tag + " · " + instrument.description
          : "—",
      };
    })
    .filter(
      ({ record, instrumentLabel }) =>
        (!result || record.result === result) &&
        (!month || record.execution_date.startsWith(month)) &&
        (!normalized ||
          [record.certificate_number, instrumentLabel].some((value) =>
            value.toLocaleLowerCase("pt-BR").includes(normalized),
          )),
    );

  return (
    <section
      aria-labelledby="calibration-history-heading"
      className="grid min-w-0 gap-4"
    >
      <Card
        size="sm"
        className="grid gap-2 p-3 min-[360px]:grid-cols-2 xl:grid-cols-[minmax(14rem,2fr)_minmax(10rem,1fr)_minmax(11rem,1fr)_auto]"
      >
        <div className="relative min-w-0 min-[360px]:col-span-2 xl:col-span-1">
          <FieldLabel className="sr-only" htmlFor="calibration-history-search">
            Buscar calibrações
          </FieldLabel>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="calibration-history-search"
            className="h-11 bg-muted/45 pl-9"
            placeholder="Buscar por código, TAG ou instrumento…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <NativeSelect
          aria-label="Resultado"
          value={result}
          onChange={(event) => setResult(event.target.value)}
          className="w-full [&>select]:h-11"
        >
          <NativeSelectOption value="">Todos os resultados</NativeSelectOption>
          {results.map((value) => (
            <NativeSelectOption key={value}>{value}</NativeSelectOption>
          ))}
        </NativeSelect>
        <div className="flex min-w-0 items-center gap-2">
          <FieldLabel
            className="shrink-0 text-xs text-muted-foreground"
            htmlFor="calibration-history-month"
          >
            Mês<span className="sr-only"> da execução</span>
          </FieldLabel>
          <Input
            className="h-11 min-w-0"
            id="calibration-history-month"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          className="min-[360px]:col-span-2 xl:col-span-1"
          onClick={() => {
            setQuery("");
            setResult("");
            setMonth("");
          }}
        >
          <X aria-hidden="true" /> Limpar filtros
        </Button>
      </Card>
      <Card className="min-w-0 gap-0">
        <CardHeader className="pb-4">
          <CardTitle>
            <h2 id="calibration-history-heading" className="font-semibold">
              Histórico de calibrações
            </h2>
          </CardTitle>
          <CardDescription>
            Registros do mais recente ao mais antigo.
          </CardDescription>
        </CardHeader>
        {rows.length > 0 ? (
          <Table
            aria-labelledby="calibration-history-heading"
            className="table-fixed"
          >
            <TableHeader className="border-t bg-muted/65 [&_th]:text-xs [&_th]:text-muted-foreground">
              <TableRow>
                <TableHead scope="col" className="pl-4 lg:w-1/5">
                  Certificado
                </TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">
                  Instrumento
                </TableHead>
                <TableHead scope="col" className="hidden w-[13%] lg:table-cell">
                  Executada em
                </TableHead>
                <TableHead scope="col" className="hidden w-[18%] lg:table-cell">
                  Responsável
                </TableHead>
                <TableHead scope="col" className="hidden w-[16%] lg:table-cell">
                  Resultado
                </TableHead>
                <TableHead scope="col" className="w-24 pr-4 text-right">
                  Ação
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ record, snapshot, instrumentLabel }) => {
                const query = new URLSearchParams({ id: record.id });
                if (workspaceUnitId) query.set("unidade", workspaceUnitId);
                const approved = record.result === "Aprovado";
                const badge = (
                  <Badge
                    variant={approved ? "secondary" : "destructive"}
                    className={
                      approved ? "bg-success-soft text-success" : undefined
                    }
                  >
                    {record.result}
                  </Badge>
                );
                return (
                  <TableRow key={record.id} className="[&_td]:py-3">
                    <TableCell className="pl-4 align-top whitespace-normal wrap-anywhere">
                      <Collapsible>
                        <CollapsibleTrigger
                          render={
                            <Button
                              type="button"
                              variant="ghost"
                              className="group -ml-2 h-auto min-h-9 max-w-full justify-start px-2 text-left font-mono text-xs whitespace-normal text-primary"
                            />
                          }
                        >
                          <ChevronDown
                            aria-hidden="true"
                            className="motion-safe:transition-transform group-aria-expanded:rotate-180"
                          />
                          <span className="min-w-0 wrap-anywhere">
                            {record.certificate_number}
                          </span>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="space-y-1 pb-2 text-xs text-muted-foreground">
                          <p>
                            Faixa registrada:{" "}
                            {snapshot
                              ? `${snapshot.range_min} a ${snapshot.range_max} ${snapshot.unit}`
                              : "indisponível"}
                          </p>
                          <p>
                            Tolerância registrada:{" "}
                            {snapshot
                              ? `${snapshot.tolerance}%`
                              : "indisponível"}
                          </p>
                          <p>
                            Erro máximo: {record.max_error.toFixed(3)}% da faixa
                          </p>
                          {record.procedure_snapshot && (
                            <p>Revisão executada · {record.procedure}</p>
                          )}
                          <p>
                            Pontos registrados:{" "}
                            {Array.isArray(record.points)
                              ? record.points.length
                              : 0}
                          </p>
                        </CollapsibleContent>
                      </Collapsible>
                      <div className="space-y-1 text-xs text-muted-foreground lg:hidden">
                        <p className="font-semibold text-foreground">
                          {instrumentLabel}
                        </p>
                        <p>
                          {formatDateLabel(record.execution_date)} ·{" "}
                          {record.technician}
                        </p>
                        {badge}
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-semibold whitespace-normal wrap-anywhere lg:table-cell">
                      {instrumentLabel}
                    </TableCell>
                    <TableCell className="hidden tabular-nums lg:table-cell">
                      {formatDateLabel(record.execution_date)}
                    </TableCell>
                    <TableCell className="hidden whitespace-normal wrap-anywhere lg:table-cell">
                      {record.technician}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {badge}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="text-primary"
                        aria-label={`Abrir certificado ${record.certificate_number}`}
                        render={<Link href={"/certificados?" + query} />}
                      >
                        Abrir <ArrowRight aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <Empty className="rounded-none border-x-0 border-b-0 py-8">
            <EmptyHeader>
              <EmptyTitle>
                {calibrations.length
                  ? "Nenhum registro corresponde aos filtros."
                  : "Nenhuma calibração registrada."}
              </EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
        <CardFooter
          aria-live="polite"
          className="text-xs text-muted-foreground"
        >
          {rows.length} de {calibrations.length} registros
        </CardFooter>
      </Card>
    </section>
  );
}
