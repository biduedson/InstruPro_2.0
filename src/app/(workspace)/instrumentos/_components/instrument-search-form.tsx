"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export type VariableOption = { value: string; label: string };

export function InstrumentSearchForm({
  initialQuery,
  initialVariable,
}: {
  initialQuery: string;
  initialVariable: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [variable, setVariable] = useState(initialVariable);

  const variables: VariableOption[] = [
    { value: "Todas", label: "Todas as variáveis" },
    { value: "Pressão", label: "Pressão" },
    { value: "Temperatura", label: "Temperatura" },
    { value: "Vazão", label: "Vazão" },
    { value: "Nível", label: "Nível" },
  ];

  const currentVariable =
    variables.find((item) => item.value === variable)?.value ?? "Todas";

  function navigate(next: URLSearchParams) {
    router.push(`/instrumentos?${next.toString()}`);
  }

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value === "" || value === "Todas") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    navigate(next);
  }

  function submitSearch(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilter("q", query);
  }

  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div>
          <h2>Buscar e filtrar instrumentos</h2>
        </div>
      </div>
      <form onSubmit={submitSearch} className="space-y-3 pt-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="col-span-2 sm:col-span-3 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-[14px] text-muted-foreground" aria-hidden="true" />
            <input
              id="instrument-search"
              placeholder="Buscar por tag, descrição, fabricante, local ou área"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-border bg-background focus-visible:ring-2 focus-visible:ring-ring transition-colors"
            />
          </div>
          <div className="flex max-sm:flex-col">
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="w-full max-sm:w-auto shrink-0"
            >
              Buscar
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label htmlFor="instrument-variable" className="text-xs font-medium text-muted-foreground">
            Variável
          </label>
          <select
            id="instrument-variable"
            value={currentVariable}
            onChange={(event) => setFilter("variable", event.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          >
            {variables.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setQuery("");
              setVariable("Todas");
              const next = new URLSearchParams(searchParams);
              next.delete("q");
              next.delete("variable");
              navigate(next);
            }}
          >
            Limpar
          </Button>
        </div>
      </form>
    </section>
  );
}
