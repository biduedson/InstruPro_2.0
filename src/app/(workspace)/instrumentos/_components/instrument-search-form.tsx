"use client";

import { CALIBRATION_VARIABLES } from "@/types/calibration";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { X, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CALIBRATION_STATUSES } from "@/types/calibration";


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

  function navigate(values: { q: string; variable: string; status: string; area: string }) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(values)) {
      if (!value || value === "Todas" || value === "Todas as variáveis" || value === "Todas as situações" || value === "Todas as áreas") {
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
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div><h2>Buscar e filtrar instrumentos</h2></div>
      </div>
      <form onSubmit={submitSearch} className="instrument-filter-form pt-4">
        <div className="instrument-filter-search">
          <div className="relative min-w-0">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              id="instrument-search"
              aria-label="Buscar instrumentos"
              placeholder="Buscar por TAG, descrição, fabricante, local ou área..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full min-w-0 rounded-md border border-border bg-background py-2 pr-3 pl-9 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <Button type="submit" variant="outline"><Search aria-hidden="true" /> Buscar</Button>
        </div>
        <div className="instrument-filter-controls">
          <label className="sr-only" htmlFor="instrument-variable">Variável</label>
          <select id="instrument-variable" value={variable} onChange={(event) => { setVariable(event.target.value); navigate({ q: query.trim(), variable: event.target.value, status, area }); }} className="instrument-filter-select">
            <option value="Todas">Todas as variáveis</option>
            {CALIBRATION_VARIABLES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <label className="sr-only" htmlFor="instrument-status">Situação</label>
          <select id="instrument-status" value={status} onChange={(event) => { setStatus(event.target.value); navigate({ q: query.trim(), variable, status: event.target.value, area }); }} className="instrument-filter-select">
            <option value="Todas">Todas as situações</option>
            {CALIBRATION_STATUSES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <label className="sr-only" htmlFor="instrument-area">Área</label>
          <select id="instrument-area" value={area} onChange={(event) => { setArea(event.target.value); navigate({ q: query.trim(), variable, status, area: event.target.value }); }} className="instrument-filter-select">
            <option value="Todas">Todas as áreas</option>
            {areas.map((item) => <option key={item}>{item}</option>)}
          </select>
          <Button type="button" variant="outline" onClick={clearFilters}><X aria-hidden="true" /> Limpar</Button>
        </div>
      </form>
    </section>
  );
}
