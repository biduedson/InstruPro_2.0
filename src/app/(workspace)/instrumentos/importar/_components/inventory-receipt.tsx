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
    <section className="dashboard-table-section" aria-labelledby="inventory-receipt-label">
      <div className="dashboard-panel-head">
        <div>
          <h2 id="inventory-receipt-label">Resultado do lote</h2>
          <p role="status">{imported} cadastradas · {outcomes.length - imported} não cadastradas</p>
          {!historic && <Link href={"/instrumentos/importar?lote=" + id} className="dashboard-inline-link">Abrir comprovante do lote</Link>}
        </div>
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead>
              <tr><th scope="col">Linha</th><th scope="col">Tag</th><th scope="col">Resultado</th></tr>
            </thead>
            <tbody>
              {outcomes.map((row) => (
                <tr key={row.line}>
                  <td>{row.line}</td>
                  <td>{row.tag || "—"}</td>
                  <td>{OUTCOME_LABELS[row.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
