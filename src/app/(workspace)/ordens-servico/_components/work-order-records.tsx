import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { attachWorkOrderFile } from "../_actions/work-order-actions";
import type { getWorkOrderRecords } from "../_lib/work-order-data";
import { eventLabels } from "../_lib/work-order-schema";

type Props = { id: string; unitId: string; records: Awaited<ReturnType<typeof getWorkOrderRecords>>; canAttach: boolean };
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});

export function WorkOrderRecords({ id, unitId, records, canAttach }: Props) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="dashboard-panel space-y-3">
        <h2 className="text-lg font-semibold">Anexos</h2>
        {records.files === null ? <p role="alert">Não foi possível consultar os anexos.</p>
          : records.files.length === 0 ? <p>Nenhum anexo registrado.</p>
          : <ul className="space-y-2">{records.files.map((file) => <li key={file.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-all text-sm">{file.file_name} · {Math.ceil(file.size_bytes / 1024)} KiB</span>
            <Button variant="outline" size="sm" render={<a href={"/ordens-servico/" + id + "/anexos/" + file.id}
              aria-label={"Baixar " + file.file_name} />}>
              <Download aria-hidden="true" /> Baixar
            </Button>
          </li>)}</ul>}
        {canAttach && records.files !== null && records.files.length < 10 &&
          <RecordForm action={attachWorkOrderFile.bind(null, id)} idPrefix="attach" fields={[]} submitLabel="Anexar arquivo">
            <label className="grid gap-1 text-sm">PDF, PNG ou JPEG de até 2 MiB
              <input name="file" type="file" accept="application/pdf,image/png,image/jpeg" required
                className="w-full rounded-md border border-input px-3 py-2 text-sm" />
            </label>
          </RecordForm>}
      </section>
      <section className="dashboard-panel space-y-3">
        <h2 className="text-lg font-semibold">Histórico da ordem</h2>
        {records.events === null ? <p role="alert">Não foi possível consultar o histórico.</p>
          : <ol className="space-y-3">{records.events.map((event) => <li key={event.id} className="border-b border-border pb-2">
            <p className="font-medium">{eventLabels[event.action]} · {event.actor_name}</p>
            <time dateTime={event.occurred_at} className="text-sm text-muted-foreground">{dateTime.format(new Date(event.occurred_at))}</time>
            {event.note && <p className="whitespace-pre-wrap break-words text-sm">{event.note}</p>}
            {event.calibration_id && <Link className="text-sm underline"
              href={"/certificados?unidade=" + unitId + "&id=" + event.calibration_id}>Certificado da ação</Link>}
          </li>)}</ol>}
        {records.events?.length === 100 && <p className="text-sm text-muted-foreground">Exibindo os 100 eventos mais recentes.</p>}
      </section>
    </div>
  );
}
