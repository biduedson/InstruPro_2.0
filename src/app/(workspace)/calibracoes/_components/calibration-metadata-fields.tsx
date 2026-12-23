"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Dispatch, SetStateAction } from "react";
import { ClipboardCheck } from "lucide-react";
import type { ProcedureChoice } from "../_lib/procedure-choice";
import type { ReferenceChoice } from "../_lib/reference-choice";
import { CalibrationReferenceField } from "./calibration-reference-field";

import type { CalibrationMetadata } from "../_lib/calibration-schema";

type FieldKey = keyof CalibrationMetadata;

const fields: {
  key: FieldKey;
  label: string;
  required?: boolean;
  type?: string;
}[] = [
  {
    key: "execution_date",
    label: "Data de execução",
    type: "date",
    required: true,
  },
  { key: "technician", label: "Profissional executante", required: true },
  { key: "company", label: "Empresa executante", required: true },
  { key: "client", label: "Cliente", required: true },
  { key: "standard", label: "Padrão utilizado / certificado", required: true },
  { key: "traceability", label: "Rastreabilidade metrológica", required: true },
  { key: "procedure", label: "Procedimento utilizado", required: true },
  { key: "ambient_temperature", label: "Temperatura ambiente (°C)" },
  { key: "humidity", label: "Umidade relativa (%)" },
];

type Props = {
  metadata: CalibrationMetadata;
  setMetadata: Dispatch<SetStateAction<CalibrationMetadata>>;
  today: string;
  procedureId: string;
  procedureChoices: ProcedureChoice[] | null;
  onProcedureChange: (id: string) => void;
  referenceId: string;
  referenceChoices: ReferenceChoice[] | null;
  onReferenceChange: (id: string) => void;
};

export function CalibrationMetadataFields({
  metadata,
  setMetadata,
  today,
  procedureId,
  procedureChoices,
  onProcedureChange,
  referenceId,
  referenceChoices,
  onReferenceChange,
}: Props) {
  return (
    <Card role="region" aria-labelledby="calibration-metadata-heading">
      <CardHeader>
        <CardTitle>
          <h2
            id="calibration-metadata-heading"
            className="flex items-center gap-2"
          >
            <ClipboardCheck
              size={16}
              className="text-primary"
              aria-hidden="true"
            />
            Dados da execução
          </h2>
        </CardTitle>
        <CardDescription>
          Campos marcados com * são obrigatórios.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <CalibrationReferenceField
          value={referenceId}
          choices={referenceChoices}
          date={metadata.execution_date}
          onChange={onReferenceChange}
        />
        <Field className="gap-2">
          <FieldLabel htmlFor="calibration-procedure-revision">
            Revisão do procedimento
          </FieldLabel>
          <NativeSelect
            id="calibration-procedure-revision"
            value={procedureId}
            onChange={(event) => onProcedureChange(event.target.value)}
            className="w-full [&>select]:h-11"
          >
            <NativeSelectOption value="">
              Informar procedimento manualmente
            </NativeSelectOption>
            {procedureId &&
              !procedureChoices?.some(
                (choice) => choice.id === procedureId,
              ) && (
                <NativeSelectOption value={procedureId} disabled>
                  Revisão salva indisponível
                </NativeSelectOption>
              )}
            {procedureChoices?.map((choice) => (
              <NativeSelectOption key={choice.id} value={choice.id}>
                {choice.procedure.code} · rev. {choice.revision} ·{" "}
                {choice.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {procedureChoices === null && (
            <p className="text-xs text-muted-foreground">
              Não foi possível carregar as revisões publicadas.
            </p>
          )}
          {procedureChoices?.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Nenhuma revisão publicada com plano cobre este instrumento.
            </p>
          )}
        </Field>
        {fields
          .filter(
            (field) =>
              (!procedureId || field.key !== "procedure") &&
              (!referenceId ||
                (field.key !== "standard" && field.key !== "traceability")),
          )
          .map((field) => (
            <Field className="gap-2" key={field.key}>
              <FieldLabel htmlFor={`calibration-${field.key}`}>
                {field.label}
                {field.required ? " *" : ""}
              </FieldLabel>
              <Input
                id={`calibration-${field.key}`}
                type={field.type ?? "text"}
                required={field.required}
                max={field.type === "date" ? today : undefined}
                value={metadata[field.key]}
                onChange={(event) =>
                  setMetadata((current) => ({
                    ...current,
                    [field.key]: event.target.value,
                  }))
                }
              />
            </Field>
          ))}
        <Field className="gap-2 border-t pt-4 sm:col-span-2">
          <FieldLabel htmlFor="calibration-observations">
            Observações técnicas / ajuste realizado
          </FieldLabel>
          <Textarea
            id="calibration-observations"
            rows={3}
            value={metadata.observations}
            onChange={(event) =>
              setMetadata((current) => ({
                ...current,
                observations: event.target.value,
              }))
            }
          />
        </Field>
      </CardContent>
    </Card>
  );
}
