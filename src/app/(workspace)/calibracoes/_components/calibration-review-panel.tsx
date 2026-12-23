import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Card, CardTitle } from "@/components/ui/card";
import { ChevronDown, ClipboardCheck } from "lucide-react";
import { RecordForm } from "@/components/shared/record-form";
import { formatDateLabel } from "@/types/calibration";
import { CertificateMeasurementTable } from "../../certificados/_components/certificate-measurement-table";
import { parseCertificate } from "../../certificados/_lib/certificate-data";
import { decideCalibrationReview } from "../_actions/calibration-review-actions";
import type { CalibrationReviewQueue } from "../_lib/calibration-review-data";

const stateLabels = {
  released: "Certificado liberado",
  pending_review: "Aguardando revisão",
  pending_approval: "Aguardando aprovação",
  rejected: "Rejeitada",
} as const;
const eventLabels = {
  submit: "Envio",
  review: "Revisão",
  approve: "Aprovação",
  reject: "Rejeição",
};
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Props = {
  queue: CalibrationReviewQueue;
  role?: "reviewer" | "approver";
};

export function CalibrationReviewPanel({ queue, role }: Props) {
  if (!queue.error && !queue.items.length && !queue.events.length) return null;

  return (
    <Card
      role="region"
      className="px-4"
      aria-labelledby="calibration-review-title"
    >
      <CardTitle>
        <h2 id="calibration-review-title" className="flex items-center gap-2">
          <ClipboardCheck aria-hidden="true" /> Revisão e aprovação
        </h2>
      </CardTitle>
      {queue.error && (
        <Alert variant="destructive">
          <AlertDescription>
            Não foi possível carregar todos os dados da revisão.
          </AlertDescription>
        </Alert>
      )}
      {queue.items.map((item) => {
        const preview = parseCertificate(item);
        const state = item.review_state;
        const mayDecide =
          item.user_id !== queue.accountId &&
          ((state === "pending_review" && role === "reviewer") ||
            (state === "pending_approval" && role === "approver"));
        return (
          <Collapsible
            className="min-w-0 rounded-md border border-border p-3"
            key={item.id}
          >
            <CollapsibleTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  className="group h-auto min-h-8 whitespace-normal w-full justify-start text-left"
                />
              }
            >
              <ChevronDown
                aria-hidden="true"
                className="motion-safe:transition-transform group-aria-expanded:rotate-180"
              />
              {preview?.snapshot.tag ?? "Calibração"} ·{" "}
              {formatDateLabel(item.execution_date)} · {stateLabels[state]}
            </CollapsibleTrigger>
            <CollapsibleContent keepMounted className="mt-3 space-y-3">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Executante</dt>
                  <dd>{item.technician}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Resultado calculado</dt>
                  <dd>{item.result}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Padrão e rastreabilidade
                  </dt>
                  <dd>
                    {item.standard} · {item.traceability}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Procedimento</dt>
                  <dd>{item.procedure}</dd>
                </div>
              </dl>
              {preview ? (
                <CertificateMeasurementTable certificate={preview} />
              ) : (
                <Alert variant="destructive">
                  <AlertDescription>
                    As medições desta calibração estão indisponíveis.
                  </AlertDescription>
                </Alert>
              )}
              {preview &&
                mayDecide &&
                (state === "pending_review" ||
                  state === "pending_approval") && (
                  <RecordForm
                    idPrefix={"calibration-review-" + item.id}
                    submitLabel="Registrar decisão"
                    action={decideCalibrationReview.bind(null, {
                      calibrationId: item.id,
                      state,
                    })}
                    fields={[
                      {
                        name: "decision",
                        label: "Decisão",
                        value: "",
                        options: ["", "Aceitar", "Rejeitar"],
                      },
                      {
                        name: "reason",
                        label: "Motivo",
                        type: "textarea",
                        maxLength: 1000,
                      },
                    ]}
                  />
                )}
            </CollapsibleContent>
          </Collapsible>
        );
      })}
      {!!queue.events.length && (
        <Collapsible>
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="group h-auto min-h-8 whitespace-normal max-w-full justify-start text-left"
              />
            }
          >
            <ChevronDown
              aria-hidden="true"
              className="motion-safe:transition-transform group-aria-expanded:rotate-180"
            />
            Histórico recente das decisões
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="divide-y divide-border text-sm">
              {queue.events.map((event) => (
                <li key={event.id} className="py-3">
                  <p>
                    <strong>{eventLabels[event.action]}</strong> ·{" "}
                    {event.calibration.snapshot.tag} · serviço de{" "}
                    {formatDateLabel(event.calibration.execution_date)} ·{" "}
                    {stateLabels[event.to_state]}
                  </p>
                  <p className="text-muted-foreground">
                    {event.actor_name || "Conta " + event.actor_id} ·{" "}
                    {dateTime.format(new Date(event.occurred_at))}
                  </p>
                  <p className="whitespace-pre-wrap break-words">
                    {event.reason}
                  </p>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </Card>
  );
}
