"use client";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Check, ClipboardCheck, X } from "lucide-react";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import {
  stageDeviceReading,
  decideDeviceReading,
} from "../_actions/device-review-actions";
import {
  formatReviewReason,
  type DeviceReview,
  type ReviewActionResult,
} from "../_lib/device-review";
import {
  formatDeviceMeasurement,
  formatDeviceTime,
} from "../_lib/device-workspace";
import { DeviceReviewHistory } from "./device-review-history";

type PointChoice = {
  position: number;
  reference: number;
  phase: string;
  cycle: string;
  repetition?: number;
};
export type DraftChoice = {
  id: string;
  tag: string;
  updatedAt: string;
  version?: number;
  unit?: string;
  quantity?: string;
  scopeId?: string | null;
  scopeName?: string;
  points?: PointChoice[];
};

type Props = {
  reading: DeviceReading | null;
  drafts: DraftChoice[] | null;
  reviews?: DeviceReview[] | null;
  serial?: boolean;
};

export function DeviceCalibrationReview({
  reading,
  drafts,
  reviews,
  serial = false,
}: Props) {
  const router = useRouter();
  const [draftId, setDraftId] = useState("");
  const [active, setActive] = useState<DeviceReview | null>(null);
  const [position, setPosition] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{
    kind: "error" | "notice";
    text: string;
  } | null>(null);
  const [busy, startTransition] = useTransition();
  const choices = serial
    ? drafts?.filter(
        (draft) =>
          draft.quantity === reading?.quantity &&
          draft.unit === reading?.original?.unit &&
          draft.points?.length,
      )
    : drafts;
  const selected = choices?.find((draft) => draft.id === draftId);
  const target = selected?.id ?? "";
  const selectedPoint = selected?.points?.find(
    (item) => String(item.position) === position,
  );
  const selection =
    selectedPoint && selected?.version
      ? { position: selectedPoint.position, version: selected.version }
      : undefined;
  const point = active?.suggested_point;
  const reviewDraft = drafts?.find(
    (draft) => draft.id === active?.execution_id,
  );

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
        if (result.replayed)
          setMessage({
            kind: "notice",
            text: "Esta captura já foi registrada. A revisão original foi recuperada.",
          });
        router.refresh();
      } catch {
        setMessage({
          kind: "error",
          text: "Não foi possível comunicar com o servidor. Tente novamente.",
        });
      }
    });
  }

  return (
    <Card
      role="region"
      className="px-4"
      aria-labelledby="device-review-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>
            <h2 id="device-review-heading">Revisão para calibração</h2>
          </CardTitle>
          <CardDescription className="mt-1">
            {serial
              ? "Escolha um ponto vazio com a mesma grandeza e unidade da leitura. Confira o valor antes de confirmar."
              : "Use leituras sintéticas em rascunhos de homologação."}
          </CardDescription>
        </div>
        <Button
          variant="outline"
          render={
            <Link
              href={
                selected?.scopeId
                  ? "/calibracoes?unidade=" + selected.scopeId
                  : "/calibracoes"
              }
            />
          }
        >
          Abrir calibrações
        </Button>
      </div>
      {drafts === null && (
        <Alert variant="destructive">
          <AlertDescription>
            Não foi possível consultar os rascunhos.
          </AlertDescription>
        </Alert>
      )}
      {drafts?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Salve um rascunho em Calibrações para revisar uma leitura aqui.
        </p>
      )}
      {serial && !!drafts?.length && !choices?.length && (
        <p className="text-sm text-muted-foreground">
          Nenhum rascunho tem ponto vazio com a grandeza e a unidade desta
          leitura.
        </p>
      )}
      {!!choices?.length && (
        <div className="flex flex-wrap items-end gap-2">
          <Field className="min-w-0 flex-1 gap-2">
            <FieldLabel htmlFor="device-review-draft">
              Rascunho de destino
            </FieldLabel>
            <NativeSelect
              id="device-review-draft"
              className="w-full"
              value={target}
              disabled={busy}
              onChange={(event) => {
                setDraftId(event.target.value);
                setPosition("");
                setActive(null);
                setReason("");
                setMessage(null);
              }}
            >
              <NativeSelectOption value="">
                Selecione um rascunho
              </NativeSelectOption>
              {choices.map(({ id, tag, updatedAt, scopeName }) => (
                <NativeSelectOption key={id} value={id}>
                  {tag} · {scopeName ? scopeName + " · " : ""}
                  {formatDeviceTime(updatedAt)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          {serial && selected && (
            <Field className="min-w-0 flex-1 gap-2">
              <FieldLabel htmlFor="device-review-point">
                Ponto de calibração
              </FieldLabel>
              <NativeSelect
                id="device-review-point"
                className="w-full"
                value={position}
                disabled={busy}
                onChange={(event) => {
                  setPosition(event.target.value);
                  setActive(null);
                  setMessage(null);
                }}
              >
                <NativeSelectOption value="">
                  Selecione um ponto
                </NativeSelectOption>
                {selected.points?.map((item) => (
                  <NativeSelectOption key={item.position} value={item.position}>
                    {item.position} ·{" "}
                    {formatDeviceMeasurement({
                      value: item.reference,
                      unit: selected.unit ?? "",
                    })}{" "}
                    · {item.phase} · {item.cycle}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={!reading || !target || busy || (serial && !selection)}
            onClick={() =>
              reading &&
              run(() => stageDeviceReading(target, reading, selection))
            }
          >
            <ClipboardCheck aria-hidden="true" /> Revisar última leitura
          </Button>
        </div>
      )}
      {message && (
        <Alert
          role={message.kind === "error" ? "alert" : "status"}
          variant={message.kind === "error" ? "destructive" : "default"}
        >
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}
      {active && (
        <Card size="sm" className="px-3 ring-border">
          <p>
            <strong>Captura em revisão</strong> · {active.device_id} ·{" "}
            {formatDeviceMeasurement(active.reading.normalized)}
          </p>
          <p>
            <strong>Rascunho vinculado</strong> ·{" "}
            {reviewDraft ? (
              <>
                {reviewDraft.tag} · {formatDeviceTime(reviewDraft.updatedAt)}
              </>
            ) : (
              active.execution_id
            )}
          </p>
          {point && (
            <p>
              <strong>{serial ? "Ponto escolhido" : "Ponto sugerido"}</strong> ·{" "}
              {formatDeviceMeasurement({
                value: point.reference,
                unit: active.reading.normalized?.unit ?? "",
              })}
              {" · "}
              {point.phase} · {point.cycle}
              {point.repetition && <> · repetição {point.repetition}</>}
            </p>
          )}
          {active.status === "pending" ? (
            <div className="space-y-2">
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(() =>
                    decideDeviceReading({ action: "confirm", id: active.id }),
                  )
                }
              >
                <Check aria-hidden="true" /> Usar esta leitura
              </Button>
              <div className="flex flex-wrap items-end gap-2">
                <Field className="min-w-0 flex-1 gap-2">
                  <FieldLabel htmlFor="device-reject-reason">
                    Motivo da rejeição
                  </FieldLabel>
                  <Input
                    id="device-reject-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={500}
                    disabled={busy}
                    className="w-full"
                  />
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !reason.trim()}
                  onClick={() =>
                    run(() =>
                      decideDeviceReading({
                        action: "reject",
                        id: active.id,
                        reason,
                      }),
                    )
                  }
                >
                  <X aria-hidden="true" /> Rejeitar leitura
                </Button>
              </div>
            </div>
          ) : active.status === "confirmed" ? (
            <p className="text-success" role="status">
              Leitura confirmada no rascunho.
            </p>
          ) : (
            <p role="status">
              {active.status === "rejected"
                ? "Leitura rejeitada. "
                : "Leitura bloqueada. "}
              {formatReviewReason(active)}
            </p>
          )}
        </Card>
      )}
      {!serial && (
        <DeviceReviewHistory
          reviews={reviews ?? null}
          busy={busy}
          onOpen={(review) => {
            setDraftId(review.execution_id);
            setActive(review);
            setReason("");
            setMessage(null);
          }}
        />
      )}
    </Card>
  );
}
