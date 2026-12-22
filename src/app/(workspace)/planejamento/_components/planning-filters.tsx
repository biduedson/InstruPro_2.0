import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import Link from "next/link";
import { Filter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CALIBRATION_STATUSES,
  CALIBRATION_VARIABLES,
  INSTRUMENT_CRITICALITIES,
} from "@/types/calibration";
import type { PlanningParams } from "../_lib/planning-calendar";

type Props = {
  params: PlanningParams & { mes: string };
  areas: string[];
  unitId?: string;
  resetHref: string;
};

export function PlanningFilters({ params, areas, unitId, resetHref }: Props) {
  return (
    <Card className="px-4">
      <form
        action="/planejamento"
        method="get"
        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Filtros do planejamento"
      >
        {unitId && <input type="hidden" name="unidade" value={unitId} />}
        <input type="hidden" name="visao" value={params.visao} />
        <Field className="gap-2">
          <FieldLabel htmlFor="planning-filter-q">
            Buscar instrumento
          </FieldLabel>
          <span className="relative">
            <Search
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              className="pl-9"
              type="search"
              id="planning-filter-q"
              name="q"
              defaultValue={params.q}
              placeholder="TAG, descrição ou local"
            />
          </span>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="planning-filter-area">Área</FieldLabel>
          <NativeSelect
            className="w-full"
            id="planning-filter-area"
            name="area"
            defaultValue={params.area}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {areas.map((area) => (
              <NativeSelectOption key={area}>{area}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="planning-filter-criticality">
            Criticidade
          </FieldLabel>
          <NativeSelect
            className="w-full"
            id="planning-filter-criticality"
            name="criticality"
            defaultValue={params.criticality}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {INSTRUMENT_CRITICALITIES.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
            <NativeSelectOption value="sem">Sem criticidade</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="planning-filter-variable">Variável</FieldLabel>
          <NativeSelect
            className="w-full"
            id="planning-filter-variable"
            name="variable"
            defaultValue={params.variable}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {params.variable &&
              !CALIBRATION_VARIABLES.some(
                (item) => item === params.variable,
              ) && <NativeSelectOption>{params.variable}</NativeSelectOption>}
            {CALIBRATION_VARIABLES.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="planning-filter-status">Situação</FieldLabel>
          <NativeSelect
            className="w-full"
            id="planning-filter-status"
            name="status"
            defaultValue={params.status}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {CALIBRATION_STATUSES.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        {params.visao === "calendario" ? (
          <Field className="gap-2">
            <FieldLabel htmlFor="planning-filter-mes">Mês</FieldLabel>
            <Input
              className="w-full"
              id="planning-filter-mes"
              name="mes"
              type="month"
              defaultValue={params.mes}
              min="0001-01"
              max="9999-12"
              required
            />
          </Field>
        ) : (
          <input type="hidden" name="mes" value={params.mes} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">
            <Filter aria-hidden="true" /> Filtrar
          </Button>
          <Button variant="outline" render={<Link href={resetHref} />}>
            <X aria-hidden="true" /> Limpar
          </Button>
        </div>
      </form>
    </Card>
  );
}
