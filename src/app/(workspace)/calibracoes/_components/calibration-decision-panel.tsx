import { Save, Check, Plus } from "lucide-react";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";
import { Button } from "@/components/ui/button";

type Preview = {
  result: "Aprovado" | "Reprovado";
  maxError: number;
};

type Props = {
  preview: Preview | null;
  tolerance: number;
  job: "save" | "open" | "finalize" | "import" | null;
  onSaveDraft: () => void;
  online: boolean;
  saved: CalibrationRecord | null;
  onReset: () => void;
};

export function CalibrationDecisionPanel({
  preview,
  tolerance,
  job,
  onSaveDraft,
  online,
  saved,
  onReset,
}: Props) {
  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div><h2>Prévia da decisão</h2><p>A decisão definitiva é calculada no banco ao concluir a calibração.</p></div>
      </div>
      {preview ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className={`dashboard-status ${preview.result === "Aprovado" ? "dashboard-status-success" : "dashboard-status-danger"}`}>{preview.result} na prévia</span>
          <span>Maior erro com incerteza: {preview.maxError.toFixed(3)}% do span</span>
          <span>Tolerância: {tolerance}%</span>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Complete as leituras previstas para ver a prévia.</p>
      )}
      {saved && (
        <div className="mt-4 rounded-md border border-success/30 bg-success-soft p-4 text-sm text-success" role="status">
          {saved.review_state === "released"
            ? <><strong>Calibração salva: {saved.result}.</strong> Certificado {saved.certificate_number}; erro máximo {saved.max_error.toFixed(3)}%.</>
            : <><strong>{saved.review_state === "rejected" ? "Calibração rejeitada."
              : saved.review_state === "pending_approval" ? "Calibração aguardando aprovação." : "Calibração enviada para revisão."}</strong>
              {" "}Resultado calculado: {saved.result}. Consulte a fila de revisão e aprovação.</>}
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        {!saved && <Button type="button" variant="outline" onClick={onSaveDraft} disabled={!online || job !== null}>
          <Save aria-hidden="true" />
          {job === "save" ? "Salvando…" : "Salvar rascunho"}
        </Button>}
        <Button type="submit" disabled={!online || job !== null || !preview || Boolean(saved)}>
          <Check aria-hidden="true" />
          {job === "finalize" ? "Concluindo…" : "Concluir calibração"}
        </Button>
        {saved && <Button type="button" variant="outline" onClick={onReset}><Plus aria-hidden="true" /> Nova calibração</Button>}
      </div>
    </section>
  );
}
