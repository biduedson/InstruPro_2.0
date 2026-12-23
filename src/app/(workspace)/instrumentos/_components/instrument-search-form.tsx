"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { X, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CALIBRATION_STATUSES,
  CALIBRATION_VARIABLES,
} from "@/types/calibration";
import { Card, CardContent } from "@/components/ui/card";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

type Props = {
  initialQuery: string;
  initialVariable: string;
  initialStatus: string;
  initialArea: string;
  areas: string[];
};

export function InstrumentSearchForm({
  initialQuery,
  initialVariable,
  initialStatus,
  initialArea,
  areas,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [variable, setVariable] = useState(initialVariable);
  const [status, setStatus] = useState(initialStatus);
  const [area, setArea] = useState(initialArea);

  function navigate(values: {
    q: string;
    variable: string;
    status: string;
    area: string;
  }) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(values)) {
      if (
        !value ||
        value === "Todas" ||
        value === "Todas as variáveis" ||
        value === "Todas as situações" ||
        value === "Todas as áreas"
      ) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    const queryString = next.toString();
    router.push(queryString ? `/instrumentos?${queryString}` : "/instrumentos");
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({ q: query.trim(), variable, status, area });
  }

  function clearFilters() {
    setQuery("");
    setVariable("Todas");
    setStatus("Todas");
    setArea("Todas");
    navigate({ q: "", variable: "Todas", status: "Todas", area: "Todas" });
  }

  return (
    <Card size="sm">
      <CardContent>
        <form
          aria-label="Buscar e filtrar instrumentos"
          onSubmit={submitSearch}
          className="grid gap-2 min-[360px]:grid-cols-2 xl:grid-cols-[minmax(14rem,2fr)_repeat(3,minmax(0,1fr))_auto_auto]"
        >
          <div className="relative min-w-0 min-[360px]:col-span-2 xl:col-span-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <FieldLabel className="sr-only" htmlFor="instrument-search">Buscar instrumentos</FieldLabel>
            <Input
              id="instrument-search"
              placeholder="TAG, descrição, número de série..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-11 bg-muted/45 pr-3 pl-9"
            />
          </div>
          <FieldLabel className="sr-only" htmlFor="instrument-variable">
            Variável
          </FieldLabel>
          <NativeSelect
            id="instrument-variable"
            value={variable}
            onChange={(event) => {
              setVariable(event.target.value);
              navigate({
                q: query.trim(),
                variable: event.target.value,
                status,
                area,
              });
            }}
            className="w-full [&>select]:h-11"
          >
            <NativeSelectOption value="Todas">
              Todas as variáveis
            </NativeSelectOption>
            {CALIBRATION_VARIABLES.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldLabel className="sr-only" htmlFor="instrument-status">
            Situação
          </FieldLabel>
          <NativeSelect
            id="instrument-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              navigate({
                q: query.trim(),
                variable,
                status: event.target.value,
                area,
              });
            }}
            className="w-full [&>select]:h-11"
          >
            <NativeSelectOption value="Todas">
              Todas as situações
            </NativeSelectOption>
            {CALIBRATION_STATUSES.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldLabel className="sr-only" htmlFor="instrument-area">
            Área
          </FieldLabel>
          <NativeSelect
            id="instrument-area"
            value={area}
            onChange={(event) => {
              setArea(event.target.value);
              navigate({
                q: query.trim(),
                variable,
                status,
                area: event.target.value,
              });
            }}
            className="w-full min-[360px]:col-span-2 xl:col-span-1 [&>select]:h-11"
          >
            <NativeSelectOption value="Todas">
              Todas as áreas
            </NativeSelectOption>
            {areas.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
          </NativeSelect>
          <Button type="submit" variant="outline">
            <Search aria-hidden="true" /> Buscar
          </Button>
          <Button type="button" variant="ghost" onClick={clearFilters}>
            <X aria-hidden="true" /> Limpar
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
