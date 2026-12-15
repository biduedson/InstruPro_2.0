import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FIELD_KEYS, INVENTORY_FIELDS, type PreviewRow } from "../_lib/inventory-preview";

type Props = { rows: PreviewRow[] };

export function InventoryPreview({ rows }: Props) {
  const valid = rows.filter((row) => row.status === "valid").length;
  return (
    <Card aria-labelledby="inventory-preview-label" className="min-w-0">
      <CardHeader>
        <CardTitle><h2 id="inventory-preview-label" className="font-semibold">Resultado da prévia</h2></CardTitle>
        <CardDescription role="status">{valid} válidas · {rows.length - valid} com pendências</CardDescription>
      </CardHeader>
      <Table className="min-w-[30rem]">
            <TableHeader className="bg-muted/60">
              <TableRow><TableHead scope="col">Linha</TableHead><TableHead scope="col">Tag</TableHead><TableHead scope="col">Descrição</TableHead><TableHead scope="col">Validação</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const data = row.status === "valid" ? row.instrument : row.source;
                return (
                  <TableRow key={row.line}>
                    <TableCell>{row.line}</TableCell>
                    <TableCell>{row.tag || "—"}</TableCell>
                    <TableCell>{String(data.description ?? "—")}</TableCell>
                    <TableCell>
                      {row.status === "invalid"
                        ? <ul className="list-disc space-y-1 pl-4 text-danger">{row.errors.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
                        : <Badge variant="secondary" className="bg-success-soft text-success">Válida</Badge>}
                      <Collapsible className="mt-2">
                        <CollapsibleTrigger render={<Button type="button" variant="ghost" className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left" />}>
                          <ChevronDown aria-hidden="true" className="motion-safe:transition-transform group-aria-expanded:rotate-180" />
                          Ver dados da linha {row.line}
                        </CollapsibleTrigger>
                        <CollapsibleContent className="mt-2 space-y-3">
                          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                            {FIELD_KEYS.filter((key) => data[key] != null && data[key] !== "").map((key) => {
                              const value = data[key];
                              return (
                                <div key={key}>
                                  <dt className="text-muted-foreground">{INVENTORY_FIELDS[key].label}</dt>
                                  <dd className="whitespace-pre-wrap break-words">{value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : String(value)}</dd>
                                </div>
                              );
                            })}
                          </dl>
                        </CollapsibleContent>
                      </Collapsible>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
      </Table>
    </Card>
  );
}
