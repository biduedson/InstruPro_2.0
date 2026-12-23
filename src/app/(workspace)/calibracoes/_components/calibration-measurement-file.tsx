"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Check, ChevronDown, FileCheck } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ImportColumnMapping } from "@/components/shared/import-column-mapping";
import {
  readTabularFile,
  type TabularFile,
  type TabularSheet,
} from "@/lib/tabular-import";
import type { MeasurementFileConfirmation } from "../_lib/measurement-file-confirmation";
import type { CalibrationDraftPoint } from "../_lib/calibration-schema";
import {
  measurementColumns,
  MEASUREMENT_OFFSETS,
  previewMeasurementFile,
  suggestMeasurementMapping,
  type MeasurementMapping,
  type MeasurementOffset,
} from "../_lib/measurement-file-preview";
import { CalibrationMeasurementFileResults } from "./calibration-measurement-file-results";

type Props = {
  points: CalibrationDraftPoint[];
  unit: string;
  draftId: string;
  draftVersion: number;
  canConfirm: boolean;
  confirming: boolean;
  onConfirm: (batch: MeasurementFileConfirmation) => Promise<boolean>;
};

export function CalibrationMeasurementFile({
  points,
  unit,
  draftId,
  draftVersion,
  canConfirm,
  confirming,
  onConfirm,
}: Props) {
  const request = useRef(0);
  const previousSubmission = useRef<{
    fingerprint: string;
    batch: MeasurementFileConfirmation;
  } | null>(null);
  const [fileName, setFileName] = useState("");
  const [file, setFile] = useState<TabularFile | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [sheet, setSheet] = useState<TabularSheet | null>(null);
  const [mapping, setMapping] = useState<MeasurementMapping>({});
  const [offset, setOffset] = useState<MeasurementOffset>("-03:00");
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const result = useMemo(
    () =>
      showPreview && sheet
        ? previewMeasurementFile(sheet, mapping, points, unit, offset)
        : null,
    [showPreview, sheet, mapping, points, unit, offset],
  );

  function selectSheet(workbook: TabularFile, index: number) {
    setShowPreview(false);
    setSheet(null);
    setSheetIndex(index);
    setError("");
    try {
      const next = workbook.readSheet(index);
      setSheet(next);
      setMapping(suggestMeasurementMapping(next.headers));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Não foi possível ler a aba.",
      );
    }
  }

  async function selectFile(input: File | undefined) {
    const id = ++request.current;
    setFile(null);
    setFileName(input?.name ?? "");
    setSheet(null);
    setShowPreview(false);
    setError("");
    setBusy(Boolean(input));
    if (!input) return;
    try {
      const next = await readTabularFile(input);
      if (request.current === id) {
        setFile(next);
        selectSheet(next, 0);
      }
    } catch (failure) {
      if (request.current === id)
        setError(
          failure instanceof Error
            ? failure.message
            : "Não foi possível ler o arquivo.",
        );
    } finally {
      if (request.current === id) setBusy(false);
    }
  }

  const readings =
    result?.rows.flatMap(({ index, issues, reading, line }) => {
      if (index === null || !reading || issues.length) return [];
      const { phase, cycle, reference, point_index, repetition } =
        points[index];
      return [
        {
          position: index,
          line,
          target: { phase, cycle, reference, point_index, repetition },
          indicated: reading.indicated,
          captured_at: reading.captured_at,
        },
      ];
    }) ?? [];

  async function submit() {
    if (!canConfirm || confirming || !readings.length) return;
    const payload = {
      draftId,
      expectedVersion: draftVersion,
      fileName,
      unit: unit.trim(),
      readings,
      sheetName: /[.]xlsx$/i.test(fileName)
        ? (file?.sheets[sheetIndex] ?? null)
        : null,
    };
    const fingerprint = JSON.stringify(payload);
    if (previousSubmission.current?.fingerprint !== fingerprint) {
      previousSubmission.current = {
        fingerprint,
        batch: { id: crypto.randomUUID(), ...payload },
      };
    }
    if (await onConfirm(previousSubmission.current.batch))
      setShowPreview(false);
  }

  return (
    <Collapsible className="mt-4 rounded-md border border-border p-3">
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
        Prévia de medições em CSV ou Excel
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted className="mt-3 space-y-3">
        <p className="text-sm text-muted-foreground">
          Use CSV UTF-8 ou Excel (.xlsx), até 2 MB, com cabeçalhos na primeira
          linha. A prévia mantém as leituras do rascunho.
        </p>
        <div className="flex flex-wrap gap-3">
          <Field className="w-full gap-2 sm:w-auto">
            <FieldLabel htmlFor="measurement-file">
              Arquivo de medições
            </FieldLabel>
            <Input
              id="measurement-file"
              type="file"
              accept=".csv,.xlsx"
              onChange={(event) => void selectFile(event.target.files?.[0])}
            />
          </Field>
          {file && file.sheets.length > 1 && (
            <Field className="w-full gap-2 sm:w-auto">
              <FieldLabel htmlFor="measurement-sheet">Aba do Excel</FieldLabel>
              <NativeSelect
                id="measurement-sheet"
                value={sheetIndex}
                className="w-full"
                onChange={(event) =>
                  selectSheet(file, Number(event.target.value))
                }
              >
                {file.sheets.map((name, index) => (
                  <NativeSelectOption key={name} value={index}>
                    {name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
          {sheet && (
            <Field className="w-full gap-2 sm:w-auto">
              <FieldLabel htmlFor="measurement-offset">
                Fuso das datas sem deslocamento
              </FieldLabel>
              <NativeSelect
                id="measurement-offset"
                value={offset}
                className="w-full"
                onChange={(event) => {
                  const next = MEASUREMENT_OFFSETS.find(
                    (option) => option === event.target.value,
                  );
                  if (next) {
                    setOffset(next);
                    setShowPreview(false);
                  }
                }}
              >
                {MEASUREMENT_OFFSETS.map((option) => (
                  <NativeSelectOption key={option} value={option}>
                    UTC{option}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
        </div>
        {busy && (
          <p role="status" className="text-sm">
            Lendo arquivo…
          </p>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {sheet && (
          <>
            <p className="text-sm text-muted-foreground">
              Use a unidade {unit}, datas em DD/MM/AAAA HH:mm ou ISO com fuso e
              números sem separador de milhar.
            </p>
            <ImportColumnMapping
              fields={measurementColumns(points)}
              headers={sheet.headers}
              mapping={mapping}
              onChange={(next) => {
                setMapping(next);
                setShowPreview(false);
              }}
            />
            <Button type="button" onClick={() => setShowPreview(true)}>
              <FileCheck aria-hidden="true" /> Validar medições do arquivo
            </Button>
          </>
        )}
        {result && <CalibrationMeasurementFileResults preview={result} />}
        {readings.length > 0 && (
          <div className="space-y-2">
            {!canConfirm && (
              <p className="text-sm text-muted-foreground">
                Salve as alterações do rascunho antes de confirmar.
              </p>
            )}
            <Button
              type="button"
              disabled={!canConfirm || confirming}
              onClick={() => void submit()}
            >
              <Check aria-hidden="true" />
              {confirming
                ? "Confirmando medições…"
                : "Confirmar medições (" + readings.length + ")"}
            </Button>
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
