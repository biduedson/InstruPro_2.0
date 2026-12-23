"use client";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function WorkspaceError({
  error,
  reset,
}: {
  error: unknown;
  reset: () => void;
}) {
  return (
    <div className="dashboard-page">
      <Empty role="alert" className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CircleAlert aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h2>Ocorreu um erro ao carregar o workspace</h2>
          </EmptyTitle>
          <EmptyDescription>
            {error instanceof Error ? error.message : "Tente novamente."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" variant="outline" onClick={reset}>
            <RotateCcw aria-hidden="true" /> Recarregar página
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}
