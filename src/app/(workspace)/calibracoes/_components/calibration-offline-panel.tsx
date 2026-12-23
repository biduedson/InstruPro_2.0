"use client";

import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CloudUpload,
  HardDrive,
  Lock,
  LockOpen,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { syncOfflineCalibrationDraft } from "@/app/_actions/calibration-actions";
import type { OfflineDraft } from "../_lib/offline-draft";
import {
  clearOfflineVault,
  offlineVaultScope,
  readOfflineVault,
  removeOfflineEntry,
  unlockOfflineVault,
  writeOfflineDraft,
  type OfflineVaultEntry,
} from "../_lib/offline-draft-vault";

type Props = {
  accountId: string;
  workspaceUnitId?: string;
  online: boolean;
  allowed: boolean;
  canCapture: boolean;
  capture: () => Pick<OfflineDraft, "identity" | "payload"> | null;
  onRestore: (draft: OfflineDraft, asNew: boolean) => boolean;
  onSynced: () => void;
  labelInstrument: (id: string) => string;
};

export function CalibrationOfflinePanel({
  accountId,
  workspaceUnitId,
  online,
  allowed,
  canCapture,
  capture,
  onRestore,
  onSynced,
  labelInstrument,
}: Props) {
  const scope = offlineVaultScope(accountId, workspaceUnitId);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [entries, setEntries] = useState<OfflineVaultEntry[]>([]);
  const [issues, setIssues] = useState<
    Record<string, { message: string; review: boolean; access: boolean }>
  >({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    if (!key || !allowed) return;
    let active = true;
    const reload = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith(scope)) {
        if (!event.key || event.key === scope + "configuration") {
          setEntries([]);
          setKey(null);
          return;
        }
        void readOfflineVault(scope, key).then(
          (next) => {
            if (active) setEntries(next);
          },
          () => {
            if (active) {
              setEntries([]);
              setKey(null);
            }
          },
        );
      }
    };
    window.addEventListener("storage", reload);
    return () => {
      active = false;
      window.removeEventListener("storage", reload);
    };
  }, [allowed, key, scope]);

  async function run(action: () => Promise<void>, fallback: string) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage(fallback);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const secret = new FormData(form).get("secret");
    if (typeof secret !== "string" || secret.length < 16) return;
    form.reset();
    void run(async () => {
      const unlocked = await unlockOfflineVault(scope, secret);
      setEntries(await readOfflineVault(scope, unlocked));
      setKey(unlocked);
    }, "Confira a frase secreta. O armazenamento offline precisa de um navegador compatível em HTTPS ou localhost.");
  }

  function captureDraft() {
    if (!key) return;
    const current = capture();
    if (!current) {
      setMessage("Revise os dados do rascunho antes de salvar a cópia.");
      return;
    }
    void run(async () => {
      const draft = {
        ...current,
        accountId,
        operationId: crypto.randomUUID(),
        queuedAt: new Date().toISOString(),
      };
      await writeOfflineDraft(scope, key, draft);
      setEntries(await readOfflineVault(scope, key));
      setMessage("Cópia salva neste navegador. Sincronização pendente.");
    }, "Não foi possível salvar a cópia. Verifique o armazenamento ou sincronize as pendências. Limite de 8 rascunhos por inventário.");
  }

  function sync(entry: OfflineVaultEntry) {
    if (!key || !online) return;
    void run(async () => {
      const result = await syncOfflineCalibrationDraft(entry.draft);
      if (result.status === "synced") {
        await removeOfflineEntry(scope, entry);
        setEntries(await readOfflineVault(scope, key));
        onSynced();
        setMessage(
          "Rascunho sincronizado. Retome a versão do servidor na lista de rascunhos.",
        );
        return;
      }
      setIssues((previous) => ({
        ...previous,
        [entry.draft.operationId]: {
          message: result.message,
          review: result.status === "review",
          access: result.status === "access",
        },
      }));
    }, "A comunicação foi interrompida. A cópia continua pendente.");
  }

  return (
    <Card
      role="region"
      className="gap-3 px-4"
      aria-labelledby="offline-drafts-heading"
    >
      <CardTitle>
        <h2 id="offline-drafts-heading">Rascunhos offline</h2>
      </CardTitle>
      <p className="text-sm text-muted-foreground">
        {online
          ? "Conexão disponível. Sincronize as cópias pendentes."
          : "Sem conexão. Mantenha esta tela aberta para trabalhar."}
      </p>
      {!allowed ? (
        <p className="text-sm text-muted-foreground">
          Sua conta está sem permissão de edição neste inventário. Você pode
          limpar os dados locais.
        </p>
      ) : !key ? (
        <form onSubmit={unlock} className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Use em dispositivo particular. Crie ou informe a mesma frase secreta
            para abrir a fila deste inventário. Use pelo menos 16 caracteres e
            uma frase diferente da senha de login.
          </p>
          <FieldLabel htmlFor="offline-secret">
            Frase secreta do navegador
          </FieldLabel>
          <div className="flex flex-wrap gap-2">
            <Input
              id="offline-secret"
              name="secret"
              type="password"
              minLength={16}
              maxLength={256}
              required
              autoComplete="new-password"
              className="max-w-sm"
            />
            <Button type="submit" variant="outline" disabled={busy}>
              <LockOpen aria-hidden="true" /> Desbloquear fila
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy || !canCapture}
              onClick={captureDraft}
            >
              <HardDrive aria-hidden="true" /> Salvar cópia neste navegador
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setEntries([]);
                setIssues({});
                setKey(null);
              }}
            >
              <Lock aria-hidden="true" /> Bloquear fila
            </Button>
          </div>
          <p role="status" className="text-sm">
            {entries.length}{" "}
            {entries.length === 1 ? "cópia pendente" : "cópias pendentes"}
          </p>
          <ul className="space-y-3">
            {entries.map((entry) => {
              const issue = issues[entry.draft.operationId];
              return (
                <li key={entry.key} className="space-y-2 rounded-md border p-3">
                  <p className="text-sm font-medium">
                    {labelInstrument(entry.draft.payload.instrument_id)} ·{" "}
                    {new Date(entry.draft.queuedAt).toLocaleString("pt-BR")}
                  </p>
                  {issue && (
                    <Alert variant="destructive">
                      <AlertDescription>{issue.message}</AlertDescription>
                    </Alert>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy || !online}
                      onClick={() => sync(entry)}
                    >
                      <CloudUpload aria-hidden="true" /> Sincronizar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy || issue?.access}
                      onClick={() => {
                        if (onRestore(entry.draft, Boolean(issue?.review)))
                          setMessage(
                            issue?.review
                              ? "Cópia carregada para revisão como nova execução. Compare com o servidor antes de salvar."
                              : "Cópia carregada no formulário.",
                          );
                      }}
                    >
                      <RotateCcw aria-hidden="true" />{" "}
                      {issue?.review
                        ? "Revisar como novo rascunho"
                        : "Retomar cópia"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Excluir esta cópia local?"))
                          void run(async () => {
                            await removeOfflineEntry(scope, entry);
                            setEntries(await readOfflineVault(scope, key));
                          }, "Não foi possível excluir a cópia local.");
                      }}
                    >
                      <Trash2 aria-hidden="true" /> Excluir cópia
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Button
        type="button"
        variant="ghost"
        disabled={busy}
        onClick={() => {
          if (
            window.confirm(
              "Excluir todas as cópias locais deste inventário neste navegador?",
            )
          )
            void run(async () => {
              await clearOfflineVault(scope);
              setEntries([]);
              setIssues({});
              setKey(null);
              setMessage("Cópias locais removidas.");
            }, "Não foi possível limpar o armazenamento offline.");
        }}
      >
        <Trash2 aria-hidden="true" /> Limpar dados offline deste inventário
      </Button>
      {message && (
        <p className="text-sm" role="status">
          {message}
        </p>
      )}
    </Card>
  );
}
