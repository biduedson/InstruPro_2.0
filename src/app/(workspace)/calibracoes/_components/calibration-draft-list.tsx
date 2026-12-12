import { FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Instrument } from "@/types/calibration";
import type { ExecutionDraftSummary } from "../_lib/execution-draft";

type Props = {
  drafts: ExecutionDraftSummary[] | null;
  instruments: Instrument[];
  activeId?: string;
  busy: boolean;
  onOpen: (id: string) => void;
};

const updatedAt = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});

export function CalibrationDraftList({ drafts, instruments, activeId, busy, onOpen }: Props) {
  if (drafts === null) return <p className="text-sm text-muted-foreground">Não foi possível carregar os rascunhos.</p>;
  if (drafts.length === 0) return null;
  const tags = new Map(instruments.map(({ id, tag }) => [id, tag]));
  return (
    <section className="dashboard-panel" aria-labelledby="calibration-drafts-heading">
      <div className="dashboard-panel-head">
        <h2 id="calibration-drafts-heading">Rascunhos de execução</h2>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {drafts.map((draft) => (
          <li className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm" key={draft.id}>
            <span><strong>{tags.get(draft.instrument_id) ?? "Instrumento"}</strong> · <time dateTime={draft.updated_at}>{updatedAt.format(new Date(draft.updated_at))}</time></span>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpen(draft.id)}>
              <FolderOpen aria-hidden="true" />
              {activeId === draft.id ? "Reabrir versão salva" : "Retomar rascunho"}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
