"use client";

import { Check, ClipboardCheck, X } from "lucide-react";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import { stageDeviceReading, decideDeviceReading } from "../_actions/device-review-actions";
import { formatReviewReason, type DeviceReview, type ReviewActionResult } from "../_lib/device-review";
import { formatDeviceMeasurement, formatDeviceTime } from "../_lib/device-workspace";
import { DeviceReviewHistory } from "./device-review-history";

export type DraftChoice = { id: string; tag: string; updatedAt: string };

type Props = {
  reading: DeviceReading | null;
  drafts: DraftChoice[] | null;
  reviews: DeviceReview[] | null;
};

const fieldClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";

export function DeviceCalibrationReview({ reading, drafts, reviews }: Props) {
  const router = useRouter();
  const [draftId, setDraftId] = useState("");
  const [active, setActive] = useState<DeviceReview | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "notice"; text: string } | null>(null);
  const [busy, startTransition] = useTransition();
  const target = drafts?.some((draft) => draft.id === draftId) ? draftId : "";
  const point = active?.suggested_point;
  const reviewDraft = drafts?.find((draft) => draft.id === active?.execution_id);

  function run(operation: () => Promise<ReviewActionResult>) {
    if (busy) return;
    startTransition(async () => {
      setMessage(null);
      try {
        const result = await operation();
        if (result.status === "error") {
          setMessage({ kind: "error", text: result.message });
          return;
        }
        setActive(result.review);
        setReason("");
        if (result.replayed) setMessage({ kind: "notice", text: "Esta captura já foi registrada. A revisão original foi recuperada." });
        router.refresh();
      } catch {
        setMessage({ kind: "error", text: "Não foi possível comunicar com o servidor. Tente novamente." });
      }
    });
  }

  return (
    <section className="dashboard-panel space-y-4" aria-labelledby="device-review-heading">
      <div className="dashboard-panel-head">
        <div>
          <h2 id="device-review-heading">Revisão para calibração</h2>
          <p>Use leituras sintéticas em rascunhos de homologação.</p>
        </div>
        <Link className="dashboard-inline-link" href="/calibracoes">Abrir calibrações</Link>
      </div>
      {drafts === null && <p className="text-sm text-danger" role="alert">Não foi possível consultar os rascunhos.</p>}
      {drafts?.length === 0 && <p className="text-sm text-muted-foreground">Salve um rascunho em Calibrações para revisar uma leitura aqui.</p>}
      {!!drafts?.length && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <label className="block text-sm font-medium" htmlFor="device-review-draft">Rascunho de destino</label>
            <select id="device-review-draft" className={fieldClass} value={target} disabled={busy}
              onChange={(event) => { setDraftId(event.target.value); setActive(null); setReason(""); setMessage(null); }}>
              <option value="">Selecione um rascunho</option>
              {drafts.map(({ id, tag, updatedAt }) => <option key={id} value={id}>{tag} · {formatDeviceTime(updatedAt)}</option>)}
            </select>
          </div>
          <Button type="button" variant="outline" disabled={!reading || !target || busy}
            onClick={() => reading && run(() => stageDeviceReading(target, reading))}><ClipboardCheck aria-hidden="true" /> Revisar última leitura</Button>
        </div>
      )}
      {message && <p role={message.kind === "error" ? "alert" : "status"}
        className={message.kind === "error" ? "text-sm text-danger" : "text-sm text-muted-foreground"}>{message.text}</p>}
      {active && (
        <div className="space-y-3 rounded-md border border-border p-3 text-sm">
          <p><strong>Captura em revisão</strong> · {active.device_id} · {formatDeviceMeasurement(active.reading.normalized)}</p>
          <p><strong>Rascunho vinculado</strong> · {reviewDraft ? <>{reviewDraft.tag} · {formatDeviceTime(reviewDraft.updatedAt)}</> : active.execution_id}</p>
          {point && <p><strong>Ponto sugerido</strong> · {formatDeviceMeasurement({ value: point.reference, unit: active.reading.normalized?.unit ?? "" })}
            {" · "}{point.phase} · {point.cycle}{point.repetition && <> · repetição {point.repetition}</>}
          </p>}
          {active.status === "pending" ? (
            <div className="space-y-2">
              <Button type="button" disabled={busy} onClick={() => run(() => decideDeviceReading({ action: "confirm", id: active.id }))}>
                <Check aria-hidden="true" /> Usar esta leitura
              </Button>
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <label htmlFor="device-reject-reason" className="block text-sm font-medium">Motivo da rejeição</label>
                  <input id="device-reject-reason" value={reason} onChange={(event) => setReason(event.target.value)}
                    maxLength={500} disabled={busy} className={fieldClass} />
                </div>
                <Button type="button" variant="outline" disabled={busy || !reason.trim()}
                  onClick={() => run(() => decideDeviceReading({ action: "reject", id: active.id, reason }))}><X aria-hidden="true" /> Rejeitar leitura</Button>
              </div>
            </div>
          ) : active.status === "confirmed" ? (
            <p className="text-success" role="status">Leitura confirmada no rascunho.</p>
          ) : <p role="status">{active.status === "rejected" ? "Leitura rejeitada. " : "Leitura bloqueada. "}{formatReviewReason(active)}</p>}
        </div>
      )}
      <DeviceReviewHistory reviews={reviews} busy={busy} onOpen={(review) => { setDraftId(review.execution_id); setActive(review); setReason(""); setMessage(null); }} />
    </section>
  );
}
