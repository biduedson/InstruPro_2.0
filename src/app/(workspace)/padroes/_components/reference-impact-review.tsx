import { ChevronDown } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { formatDateLabel } from "@/types/calibration";
import { recordReferenceImpact } from "../_actions/reference-standard-actions";
import {
  REFERENCE_IMPACT_OUTCOMES,
  type AffectedCalibration,
} from "../_lib/reference-impact";
import { RecordForm } from "@/components/shared/record-form";

const formatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Props = {
  calibration: AffectedCalibration;
  standardId: string;
  certificateId: string;
  canConclude: boolean;
};

export function ReferenceImpactReview({
  calibration,
  standardId,
  certificateId,
  canConclude,
}: Props) {
  const events = [...calibration.impact_events].sort(
    (first, second) => second.id - first.id,
  );
  const current = events[0];
  const closed = current && current.outcome !== REFERENCE_IMPACT_OUTCOMES[0];

  return (
    <li className="space-y-2 rounded-md border border-border p-3">
      <p>
        <Link className="underline" href={`/certificados?id=${calibration.id}`}>
          {calibration.certificate_number}
        </Link>
        {" · "}
        {formatDateLabel(calibration.execution_date)}
        {" · Resultado original: "}
        {calibration.result}
      </p>
      <p className="font-medium">
        Tratativa: {current?.outcome ?? "Pendente de análise"}
      </p>
      {events.length > 0 && (
        <ol className="space-y-2">
          {events.map((event) => (
            <li key={event.id} className="border-l border-border pl-3">
              <p>
                {event.outcome} · Responsável: {event.responsible}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatter.format(new Date(event.recorded_at))} · Registrado por{" "}
                {event.recorded_by}
              </p>
              <p className="whitespace-pre-wrap break-words">{event.notes}</p>
              {event.evidence_url && (
                <Button
                  nativeButton={false}
                  role="link"
                  variant="link"
                  size="sm"
                  className="px-0"
                  render={
                    <a
                      href={event.evidence_url}
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                >
                  Abrir evidência
                </Button>
              )}
            </li>
          ))}
        </ol>
      )}
      {!closed && (
        <Collapsible>
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left"
              />
            }
          >
            <ChevronDown
              aria-hidden="true"
              className="motion-safe:transition-transform group-aria-expanded:rotate-180"
            />
            Registrar tratativa
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted className="mt-2 space-y-3">
            <RecordForm
              idPrefix={`impact-${calibration.id}`}
              submitLabel="Salvar tratativa"
              action={recordReferenceImpact.bind(
                null,
                standardId,
                certificateId,
                calibration.id,
              )}
              fields={[
                {
                  name: "outcome",
                  label: "Decisão da revisão",
                  options: canConclude
                    ? REFERENCE_IMPACT_OUTCOMES
                    : [REFERENCE_IMPACT_OUTCOMES[0]],
                },
                {
                  name: "responsible",
                  label: "Responsável pela análise",
                  value: current?.responsible,
                  maxLength: 120,
                },
                {
                  name: "notes",
                  label: "Tratativa e justificativa",
                  type: "textarea",
                  maxLength: 2000,
                },
                {
                  name: "evidenceUrl",
                  label: "Link HTTPS da evidência",
                  type: "url",
                  optional: true,
                  maxLength: 2048,
                },
              ]}
            />
          </CollapsibleContent>
        </Collapsible>
      )}
    </li>
  );
}
