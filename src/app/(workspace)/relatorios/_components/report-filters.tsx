import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INSTRUMENT_CRITICALITIES } from "@/types/calibration";
import type { InstrumentScope } from "../../instrumentos/_lib/instrument-scopes";
import {
  stateLabels,
  workOrderState,
} from "../../ordens-servico/_lib/work-order-schema";
import {
  reportLabels,
  REPORT_FILE_KEYS,
  usesCalibrationHistory,
  type ReportSelection,
} from "../_lib/report-selection";

type Props = {
  values: ReportSelection;
  scopes: InstrumentScope[];
  areas: string[];
  variables: string[];
};

export function ReportFilters({ values, scopes, areas, variables }: Props) {
  const history = usesCalibrationHistory(values.relatorio);
  const dateLabel = history ? "Execução" : "Vencimento";

  return (
    <Card className="px-4">
      <form
        action="/relatorios"
        method="get"
        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Filtros do relatório"
      >
        <Field className="gap-2">
          <FieldLabel htmlFor="report-filter-unidade">Inventário</FieldLabel>
          <NativeSelect
            id="report-filter-unidade"
            name="unidade"
            defaultValue={values.unidade}
            className="w-full"
          >
            <NativeSelectOption value="">Pessoal</NativeSelectOption>
            {scopes.map((scope) => (
              <NativeSelectOption key={scope.id} value={scope.id}>
                {scope.company} · {scope.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="report-filter-relatorio">Relatório</FieldLabel>
          <NativeSelect
            id="report-filter-relatorio"
            name="relatorio"
            defaultValue={values.relatorio}
            className="w-full"
          >
            {REPORT_FILE_KEYS.map((key) => (
              <NativeSelectOption key={key} value={key}>
                {reportLabels[key]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="report-filter-de">{dateLabel} de</FieldLabel>
          <Input
            id="report-filter-de"
            name="de"
            type="date"
            defaultValue={values.de}
            min="0001-01-01"
          />
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="report-filter-ate">{dateLabel} até</FieldLabel>
          <Input
            id="report-filter-ate"
            name="ate"
            type="date"
            defaultValue={values.ate}
            min="0001-01-01"
          />
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="report-filter-area">Área</FieldLabel>
          <NativeSelect
            id="report-filter-area"
            name="area"
            defaultValue={values.area}
            className="w-full"
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {areas.map((area) => (
              <NativeSelectOption key={area}>{area}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="report-filter-variavel">Variável</FieldLabel>
          <NativeSelect
            id="report-filter-variavel"
            name="variavel"
            defaultValue={values.variavel}
            className="w-full"
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {variables.map((variable) => (
              <NativeSelectOption key={variable}>{variable}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="report-filter-criticidade">
            Criticidade
          </FieldLabel>
          <NativeSelect
            id="report-filter-criticidade"
            name="criticidade"
            defaultValue={values.criticidade}
            className="w-full"
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            <NativeSelectOption value="sem">
              Sem criticidade registrada
            </NativeSelectOption>
            {INSTRUMENT_CRITICALITIES.map((value) => (
              <NativeSelectOption key={value}>{value}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        {history && (
          <Field className="gap-2">
            <FieldLabel htmlFor="report-filter-resultado">Resultado</FieldLabel>
            <NativeSelect
              id="report-filter-resultado"
              name="resultado"
              defaultValue={values.resultado}
              className="w-full"
            >
              <NativeSelectOption value="">Todos</NativeSelectOption>
              <NativeSelectOption>Aprovado</NativeSelectOption>
              <NativeSelectOption>Reprovado</NativeSelectOption>
            </NativeSelect>
          </Field>
        )}
        {values.relatorio === "ordens-servico" && (
          <Field className="gap-2">
            <FieldLabel htmlFor="report-filter-estado">
              Estado da ordem
            </FieldLabel>
            <NativeSelect
              id="report-filter-estado"
              name="estado"
              defaultValue={values.estado}
              className="w-full"
            >
              <NativeSelectOption value="">Todos</NativeSelectOption>
              {workOrderState.options.map((status) => (
                <NativeSelectOption key={status} value={status}>
                  {stateLabels[status]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}
        <div className="self-end">
          <Button type="submit">
            <Filter aria-hidden="true" /> Aplicar filtros
          </Button>
        </div>
      </form>
    </Card>
  );
}
