import type { CalibrationRecord } from "@/app/_actions/calibration-actions";
import { Button } from "@/components/ui/button";

type Preview = {
  result: "Aprovado" | "Reprovado";
  maxError: number;
};

type Props = {
  preview: Preview | null;
  tolerance: number;
  isSaving: boolean;
  errorMessage: string | null;
  saved: CalibrationRecord | null;
  onReset: () => void;
};

export function CalibrationDecisionPanel({
  preview,
  tolerance,
  isSaving,
  errorMessage,
  saved,
  onReset,
}: Props) {
  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div><h2>Prévia da decisão</h2><p>A decisão definitiva é calculada no banco ao salvar.</p></div>
      </div>
      {preview ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className={`dashboard-status ${preview.result === "Aprovado" ? "dashboard-status-success" : "dashboard-status-danger"}`}>{preview.result} na prévia</span>
          <span>Maior erro com incerteza: {preview.maxError.toFixed(3)}% do span</span>
          <span>Tolerância: {tolerance}%</span>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Complete os pontos ascendentes e descendentes para ver a prévia.</p>
      )}
      {errorMessage && <p className="mt-4 rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger" role="alert">{errorMessage}</p>}
      {saved && (
        <div className="mt-4 rounded-md border border-success/30 bg-success-soft p-4 text-sm text-success" role="status">
          <strong>Calibração salva: {saved.result}.</strong> Certificado {saved.certificate_number}; resultado calculado pelo banco, erro máximo {saved.max_error.toFixed(3)}%.
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="submit" disabled={isSaving || !preview || Boolean(saved)}>{isSaving ? "Registrando…" : "Registrar calibração"}</Button>
        {saved && <Button type="button" variant="outline" onClick={onReset}>Nova calibração</Button>}
      </div>
    </section>
  );
}
