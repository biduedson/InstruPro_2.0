"use client";

import { FileCheck } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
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
      <section className="dashboard-panel space-y-4" aria-labelledby="inventory-file-label">
        <div className="space-y-1">
          <label id="inventory-file-label" htmlFor="inventory-file" className="block font-medium">Arquivo de inventário</label>
          <p className="text-sm text-muted-foreground">CSV UTF-8 ou Excel (.xlsx), até 2 MB, com cabeçalhos na primeira linha. Use até 500 registros e 64 colunas por aba.</p>
          <input type="file" id="inventory-file" accept=".csv,.xlsx" disabled={confirming}
            className="block max-w-full rounded-md border border-border p-2 text-sm"
            onChange={(event) => void changeFile(event.target.files?.[0])} />
        </div>
        {workbook && workbook.sheets.length > 1 && (
          <div className="space-y-1">
            <label className="block text-sm font-medium" htmlFor="inventory-sheet">Aba do Excel</label>
            <select id="inventory-sheet" value={sheetIndex} disabled={confirming}
              className="rounded-md border border-border bg-background px-3 py-2 text-sm"
              onChange={(event) => selectSheet(workbook, Number(event.target.value))}>
              {workbook.sheets.map((name, index) => <option key={name} value={index}>{name}</option>)}
            </select>
          </div>
        )}
        {busy && <p role="status" className="text-sm">Lendo arquivo…</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </section>

      {sheet && (
        <form className="dashboard-panel space-y-4" onSubmit={(event) => {
          event.preventDefault();
          setPreviewVersion((value) => value + 1);
          setPreview(previewInventory(sheet, mapping, existingTags));
        }}>
          <h2 className="font-semibold">Mapear colunas</h2>
          <p className="text-sm text-muted-foreground">Campos com * são obrigatórios. Use vírgula ou ponto decimal sem separador de milhar e datas em DD/MM/AAAA ou AAAA-MM-DD.</p>
          <fieldset disabled={confirming}>
            <ImportColumnMapping fields={INVENTORY_COLUMNS} headers={sheet.headers} mapping={mapping} onChange={(next) => {
              setMapping(next);
              setPreview(null);
            }} />
          </fieldset>
          <Button type="submit" disabled={confirming}><FileCheck aria-hidden="true" /> Validar arquivo</Button>
        </form>
      )}

      {preview && (preview.errors.length
        ? <ul role="alert" className="dashboard-panel list-disc space-y-1 pl-8 text-sm text-danger">
            {preview.errors.map((message, index) => <li key={index}>{message}</li>)}
          </ul>
        : <>
            <InventoryPreview rows={preview.rows} />
            <InventoryConfirmation key={previewVersion} rows={preview.rows}
              onPendingChange={setConfirming} />
          </>)}
    </>
  );
}
