import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import Link from "next/link";
import { ChevronDown, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { formatDateLabel } from "@/types/calibration";
import {
  closeNonconformity,
  saveNonconformityTreatment,
} from "../_actions/nonconformity-actions";
import type { InstrumentNonconformity } from "../_lib/nonconformity-data";

type Props = {
  item: InstrumentNonconformity;
  unitId: string;
  canEdit: boolean;
  canClose: boolean;
};

export function NonconformityTreatmentPanel({
  item,
  unitId,
  canEdit,
  canClose,
}: Props) {
  const fields = [
    {
      name: "containment",
      label: "Contenção",
      value: item.containment,
      type: "textarea",
      maxLength: 2000,
    },
    {
      name: "cause",
      label: "Causa raiz",
      value: item.root_cause,
      type: "textarea",
      maxLength: 2000,
    },
    {
      name: "corrective",
      label: "Ação corretiva",
      value: item.corrective_action,
      type: "textarea",
      maxLength: 2000,
    },
    {
      name: "preventive",
      label: "Ação preventiva",
      value: item.preventive_action,
      type: "textarea",
      maxLength: 2000,
    },
    {
      name: "responsible",
      label: "Responsável pelo tratamento",
      value: item.treatment_responsible,
      maxLength: 2000,
    },
    {
      name: "due_on",
      label: "Prazo",
      value: item.treatment_due_on,
      type: "date",
    },
    {
      name: "completed_on",
      label: "Data de conclusão das ações",
      value: item.treatment_completed_on,
      type: "date",
      optional: true,
    },
    {
      name: "evidence",
      label: "Descrição das evidências",
      value: item.treatment_evidence,
      type: "textarea",
      maxLength: 2000,
      optional: true,
    },
    {
      name: "evidence_url",
      label: "Link para evidência",
      value: item.evidence_url,
      type: "url",
      maxLength: 1000,
      optional: true,
    },
  ] as const;
  const target = { id: item.id, version: item.version };
  const open = item.state === "open";
  const ready = Boolean(
    item.assessed_at &&
    item.treated_at &&
    item.treatment_completed_on &&
    (item.treatment_evidence.trim() || item.evidence_url),
  );

  return (
    <Collapsible className="space-y-3 rounded-md border border-border p-3">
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
        Tratamento e verificação de eficácia
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted className="mt-3 space-y-3">
        {open && canEdit ? (
          <RecordForm
            key={item.version}
            idPrefix={"treatment-" + item.id}
            fields={fields}
            action={saveNonconformityTreatment.bind(null, target)}
            submitLabel="Salvar tratamento"
          />
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {fields.map((field) => (
              <div key={field.name}>
                <dt className="text-muted-foreground">{field.label}</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {field.value
                    ? "type" in field && field.type === "date"
                      ? formatDateLabel(field.value)
                      : field.value
                    : "—"}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {item.evidence_url && (
          <Button
            variant="link"
            className="px-0"
            render={
              <a href={item.evidence_url} target="_blank" rel="noreferrer" />
            }
          >
            Abrir evidência vinculada
          </Button>
        )}
        {open && canClose && (
          <div className="space-y-2 border-t border-border pt-3">
            <h3 className="font-semibold">Verificar eficácia e encerrar</h3>
            <p className="text-sm text-muted-foreground">
              {ready
                ? "O sistema usa a calibração liberada mais recente. Ela precisa estar aprovada e ter sido feita após a falha e a conclusão das ações."
                : "Registre a avaliação de impacto, conclua as ações e informe as evidências para habilitar o encerramento."}
            </p>
            {ready && (
              <RecordForm
                idPrefix={"verify-" + item.id}
                submitLabel="Verificar e encerrar"
                action={closeNonconformity.bind(null, target)}
                fields={[
                  {
                    name: "verification",
                    label: "Resultado da verificação de eficácia",
                    type: "textarea",
                    maxLength: 2000,
                  },
                ]}
              />
            )}
          </div>
        )}
        {!open && (
          <div className="space-y-2 border-t border-border pt-3">
            <h3 className="font-semibold">Verificação registrada</h3>
            <p className="whitespace-pre-wrap break-words">
              {item.verification_notes}
            </p>
            {item.verified_at && (
              <p className="text-sm text-muted-foreground">
                Encerrada em{" "}
                {new Date(item.verified_at).toLocaleString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                })}
              </p>
            )}
            {item.verification_calibration_id && (
              <Button
                variant="outline"
                render={
                  <Link
                    href={
                      "/certificados?unidade=" +
                      unitId +
                      "&id=" +
                      item.verification_calibration_id
                    }
                  />
                }
              >
                <FileCheck2 aria-hidden="true" /> Certificado do reteste
              </Button>
            )}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
