import Link from "next/link";
import {
  CalendarDays,
  ChevronDown,
  Filter,
  List,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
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
  listHref: string;
  calendarHref: string;
  resetHref: string;
};

export function PlanningFilters({
  params,
  areas,
  unitId,
  listHref,
  calendarHref,
  resetHref,
}: Props) {
  const calendar = params.visao === "calendario";
  const advanced = Boolean(
    params.criticality || params.variable || params.status,
  );

  return (
    <Card size="sm">
      <CardContent className="space-y-3">
        <form
          action="/planejamento"
          method="get"
          className="space-y-3"
          aria-label="Filtros do planejamento"
        >
          {unitId && <input type="hidden" name="unidade" value={unitId} />}
          <input type="hidden" name="visao" value={params.visao} />
          {!calendar && <input type="hidden" name="mes" value={params.mes} />}
          <div className="flex flex-wrap items-end gap-2">
            <nav
              className="flex shrink-0 flex-wrap gap-2"
              aria-label="Visão do planejamento"
            >
              <Button
                nativeButton={false}
                role="link"
                variant={calendar ? "outline" : "secondary"}
                render={
                  <Link
                    href={listHref}
                    aria-current={calendar ? undefined : "page"}
                  />
                }
              >
                <List aria-hidden="true" /> Lista
              </Button>
              <Button
                nativeButton={false}
                role="link"
                variant={calendar ? "secondary" : "outline"}
                render={
                  <Link
                    href={calendarHref}
                    aria-current={calendar ? "page" : undefined}
                  />
                }
              >
                <CalendarDays aria-hidden="true" /> Calendário
              </Button>
            </nav>
            {calendar && (
              <Field className="w-full min-w-0 gap-1 sm:w-40">
                <FieldLabel htmlFor="planning-filter-mes">Mês</FieldLabel>
                <Input
                  className="h-11 min-w-0"
                  id="planning-filter-mes"
                  name="mes"
                  type="month"
                  defaultValue={params.mes}
                  min="0001-01"
                  max="9999-12"
                  required
                />
              </Field>
            )}
            <Field className="w-full min-w-0 gap-1 sm:w-44">
              <FieldLabel htmlFor="planning-filter-area">Área</FieldLabel>
              <NativeSelect
                className="w-full [&>select]:h-11"
                id="planning-filter-area"
                name="area"
                defaultValue={params.area}
              >
                <NativeSelectOption value="">Todas as áreas</NativeSelectOption>
                {areas.map((area) => (
                  <NativeSelectOption key={area}>{area}</NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field className="w-full min-w-0 gap-1 sm:flex-1 sm:basis-56">
              <FieldLabel htmlFor="planning-filter-q">
                Buscar instrumento
              </FieldLabel>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  className="h-11 bg-muted/45 pl-9"
                  type="search"
                  id="planning-filter-q"
                  name="q"
                  defaultValue={params.q}
                  placeholder="TAG, descrição ou local"
                />
              </div>
            </Field>
          </div>
          <Collapsible defaultOpen={advanced}>
            <div className="flex flex-wrap items-center gap-2">
              <CollapsibleTrigger
                render={
                  <Button type="button" variant="outline" className="group" />
                }
              >
                Mais filtros
                <ChevronDown
                  aria-hidden="true"
                  className="motion-safe:transition-transform group-aria-expanded:rotate-180"
                />
              </CollapsibleTrigger>
              <Button type="submit">
                <Filter aria-hidden="true" /> Filtrar
              </Button>
              <Button
                nativeButton={false}
                role="link"
                variant="ghost"
                render={<Link href={resetHref} />}
              >
                <X aria-hidden="true" /> Limpar
              </Button>
            </div>
            <CollapsibleContent keepMounted>
              <div className="mt-3 grid min-w-0 gap-3 border-t pt-3 sm:grid-cols-3">
                <Field className="min-w-0 gap-1">
                  <FieldLabel htmlFor="planning-filter-criticality">
                    Criticidade
                  </FieldLabel>
                  <NativeSelect
                    className="w-full [&>select]:h-11"
                    id="planning-filter-criticality"
                    name="criticality"
                    defaultValue={params.criticality}
                  >
                    <NativeSelectOption value="">Todas</NativeSelectOption>
                    {INSTRUMENT_CRITICALITIES.map((item) => (
                      <NativeSelectOption key={item}>{item}</NativeSelectOption>
                    ))}
                    <NativeSelectOption value="sem">
                      Sem criticidade
                    </NativeSelectOption>
                  </NativeSelect>
                </Field>
                <Field className="min-w-0 gap-1">
                  <FieldLabel htmlFor="planning-filter-variable">
                    Variável
                  </FieldLabel>
                  <NativeSelect
                    className="w-full [&>select]:h-11"
                    id="planning-filter-variable"
                    name="variable"
                    defaultValue={params.variable}
                  >
                    <NativeSelectOption value="">Todas</NativeSelectOption>
                    {params.variable &&
                      !CALIBRATION_VARIABLES.some(
                        (item) => item === params.variable,
                      ) && (
                        <NativeSelectOption>
                          {params.variable}
                        </NativeSelectOption>
                      )}
                    {CALIBRATION_VARIABLES.map((item) => (
                      <NativeSelectOption key={item}>{item}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <Field className="min-w-0 gap-1">
                  <FieldLabel htmlFor="planning-filter-status">
                    Situação
                  </FieldLabel>
                  <NativeSelect
                    className="w-full [&>select]:h-11"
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
              </div>
            </CollapsibleContent>
          </Collapsible>
        </form>
      </CardContent>
    </Card>
  );
}
