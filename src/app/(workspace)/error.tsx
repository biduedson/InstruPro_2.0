"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function WorkspaceError({ error, reset }: { error: unknown; reset: () => void }) {
  return (
    <div className="dashboard-page">
      <section className="dashboard-empty">
        <h2>Ocorreu um erro ao carregar o workspace</h2>
        <p className="dashboard-subtitle">
          {error instanceof Error ? error.message : "Tente novamente."}
        </p>
        <Button type="button" variant="outline" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          Recarregar página
        </Button>
      </section>
    </div>
  );
}
