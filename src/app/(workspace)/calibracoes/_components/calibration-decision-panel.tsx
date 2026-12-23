import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
    <Card role="region" aria-labelledby="calibration-decision-heading">
      <CardHeader>
        <CardTitle>
          <h2 id="calibration-decision-heading">Prévia da decisão</h2>
        </CardTitle>
        <CardDescription>
          A decisão definitiva é calculada no banco ao concluir a calibração.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {preview ? (
          <div className="flex flex-wrap items-center gap-3">
            <Badge
              variant={
                preview.result === "Aprovado" ? "outline" : "destructive"
              }
              className={
                preview.result === "Aprovado"
                  ? "border-success/30 bg-success-soft text-success"
                  : undefined
              }
            >
              {preview.result} na prévia
            </Badge>
            <span>
              Maior erro com incerteza: {preview.maxError.toFixed(3)}% do span
            </span>
            <span>Tolerância: {tolerance}%</span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Complete as leituras previstas para ver a prévia.
          </p>
        )}
        {saved && (
          <Alert role="status">
            <AlertDescription className="text-foreground">
              {saved.review_state === "released" ? (
                <>
                  <strong>Calibração salva: {saved.result}.</strong> Certificado{" "}
                  {saved.certificate_number}; erro máximo{" "}
                  {saved.max_error.toFixed(3)}%.
                </>
              ) : (
                <>
                  <strong>
                    {saved.review_state === "rejected"
                      ? "Calibração rejeitada."
                      : saved.review_state === "pending_approval"
                        ? "Calibração aguardando aprovação."
                        : "Calibração enviada para revisão."}
                  </strong>{" "}
                  Resultado calculado: {saved.result}. Consulte a fila de
                  revisão e aprovação.
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          {!saved && (
            <Button
              type="button"
              variant="outline"
              onClick={onSaveDraft}
              disabled={!online || job !== null}
            >
              <Save aria-hidden="true" />
              {job === "save" ? "Salvando…" : "Salvar rascunho"}
            </Button>
          )}
          <Button
            type="submit"
            disabled={!online || job !== null || !preview || Boolean(saved)}
          >
            <Check aria-hidden="true" />
            {job === "finalize" ? "Concluindo…" : "Concluir calibração"}
          </Button>
          {saved && (
            <Button type="button" variant="outline" onClick={onReset}>
              <Plus aria-hidden="true" /> Nova calibração
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
