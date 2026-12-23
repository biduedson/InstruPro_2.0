import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import type { InventoryOutcome } from "../_lib/inventory-receipt";

type Props = { id: string; outcomes: InventoryOutcome[]; historic?: boolean };

const OUTCOME_LABELS: Record<InventoryOutcome["status"], string> = {
  imported: "Cadastrado",
  duplicate: "Tag já cadastrada no inventário",
  excluded: "Pendência na prévia",
  invalid: "Dados rejeitados pelo servidor",
};

export function InventoryReceipt({ id, outcomes, historic = false }: Props) {
  const imported = outcomes.filter((row) => row.status === "imported").length;
  return (
    <Card aria-labelledby="inventory-receipt-label" className="min-w-0">
      <CardHeader>
        <CardTitle><h2 id="inventory-receipt-label" className="font-semibold">Resultado do lote</h2></CardTitle>
        <CardDescription role="status">{imported} cadastradas · {outcomes.length - imported} não cadastradas</CardDescription>
          {!historic && <Button nativeButton={false} role="link" variant="link" size="sm" className="px-0" render={<Link href={"/instrumentos/importar?lote=" + id} />}>Abrir comprovante do lote</Button>}
      </CardHeader>
      <Table className="min-w-[30rem]">
            <TableHeader className="bg-muted/60">
              <TableRow><TableHead scope="col">Linha</TableHead><TableHead scope="col">Tag</TableHead><TableHead scope="col">Resultado</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {outcomes.map((row) => (
                <TableRow key={row.line}>
                  <TableCell>{row.line}</TableCell>
                  <TableCell>{row.tag || "—"}</TableCell>
                  <TableCell>{OUTCOME_LABELS[row.status]}</TableCell>
                </TableRow>
              ))}
            </TableBody>
      </Table>
    </Card>
  );
}
