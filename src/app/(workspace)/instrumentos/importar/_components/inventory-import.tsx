"use client";

import { FileCheck } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldLabel, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { INVENTORY_COLUMNS, previewInventory, suggestInventoryMapping, type ColumnMapping } from "../_lib/inventory-preview";
import { readTabularFile, type TabularFile, type TabularSheet } from "@/lib/tabular-import";
import { InventoryConfirmation } from "./inventory-confirmation";
import { ImportColumnMapping } from "@/components/shared/import-column-mapping";
import { InventoryPreview } from "./inventory-preview";

type Props = { existingTags: string[] };

export function InventoryImport({ existingTags }: Props) {
  const request = useRef(0);
  const [workbook, setWorkbook] = useState<TabularFile | null>(null);
  const [sheet, setSheet] = useState<TabularSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [preview, setPreview] = useState<ReturnType<typeof previewInventory> | null>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sheetIndex, setSheetIndex] = useState(0);

  function selectSheet(file: TabularFile, index: number) {
    setSheetIndex(index);
    setSheet(null);
    setPreview(null);
    setError("");
    try {
      const next = file.readSheet(index);
      setSheet(next);
      setMapping(suggestInventoryMapping(next.headers));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível ler a aba.");
    }
  }

  async function changeFile(file: File | undefined) {
    const currentRequest = ++request.current;
    setWorkbook(null);
    setSheet(null);
    setPreview(null);
    setError("");
    setBusy(Boolean(file));
    if (!file) return;
    try {
      const next = await readTabularFile(file);
      if (request.current !== currentRequest) return;
      setWorkbook(next);
      selectSheet(next, 0);
    } catch (failure) {
      if (request.current === currentRequest) {
        setError(failure instanceof Error ? failure.message : "Não foi possível ler o arquivo.");
      }
    } finally {
      if (request.current === currentRequest) setBusy(false);
    }
  }

  return (
    <>
      <Card aria-labelledby="inventory-file-label">
        <CardContent className="space-y-4">
        <Field>
          <FieldLabel id="inventory-file-label" htmlFor="inventory-file">Arquivo de inventário</FieldLabel>
          <FieldDescription>CSV UTF-8 ou Excel (.xlsx), até 2 MB, com cabeçalhos na primeira linha. Use até 500 registros e 64 colunas por aba.</FieldDescription>
          <Input type="file" id="inventory-file" accept=".csv,.xlsx" disabled={confirming}
            className="h-10 max-w-md"
            onChange={(event) => void changeFile(event.target.files?.[0])} />
        </Field>
        {workbook && workbook.sheets.length > 1 && (
          <Field>
            <FieldLabel htmlFor="inventory-sheet">Aba do Excel</FieldLabel>
            <NativeSelect id="inventory-sheet" value={sheetIndex} disabled={confirming} className="max-w-md [&>select]:h-10"
              onChange={(event) => selectSheet(workbook, Number(event.target.value))}>
              {workbook.sheets.map((name, index) => <NativeSelectOption key={name} value={index}>{name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        )}
        {busy && <p role="status" className="text-sm">Lendo arquivo…</p>}
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        </CardContent>
      </Card>

      {sheet && (
        <Card>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          setPreviewVersion((value) => value + 1);
          setPreview(previewInventory(sheet, mapping, existingTags));
        }}>
          <CardHeader>
            <CardTitle><h2 className="font-semibold">Mapear colunas</h2></CardTitle>
            <CardDescription>Campos com * são obrigatórios. Use vírgula ou ponto decimal sem separador de milhar e datas em DD/MM/AAAA ou AAAA-MM-DD.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
          <FieldSet disabled={confirming}>
            <ImportColumnMapping fields={INVENTORY_COLUMNS} headers={sheet.headers} mapping={mapping} onChange={(next) => {
              setMapping(next);
              setPreview(null);
            }} />
          </FieldSet>
          <Button type="submit" disabled={confirming}><FileCheck aria-hidden="true" /> Validar arquivo</Button>
          </CardContent>
        </form>
        </Card>
      )}

      {preview && (preview.errors.length
        ? <Alert variant="destructive"><AlertDescription><ul className="list-disc space-y-1 pl-4">
            {preview.errors.map((message, index) => <li key={index}>{message}</li>)}
          </ul></AlertDescription></Alert>
        : <>
            <InventoryPreview rows={preview.rows} />
            <InventoryConfirmation key={previewVersion} rows={preview.rows}
              onPendingChange={setConfirming} />
          </>)}
    </>
  );
}
