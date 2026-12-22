"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Activity, Plug, RefreshCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDeviceConsole } from "../_hooks/use-device-console";
import { DeviceProfiles } from "./device-profiles";
import { DeviceMonitor } from "./device-monitor";
import {
  DeviceCalibrationReview,
  type DraftChoice,
} from "./device-calibration-review";
import type { DeviceReview } from "../_lib/device-review";
import { DeviceHistory } from "./device-history";

type Props = {
  accountId: string;
  drafts: DraftChoice[] | null;
  reviews: DeviceReview[] | null;
};

export function DeviceConsole({ accountId, drafts, reviews }: Props) {
  const consoleState = useDeviceConsole(accountId);
  const busy = consoleState.command !== null;

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <DeviceProfiles
          profiles={consoleState.workspace.profiles}
          selected={consoleState.selected}
          scenario={consoleState.scenario}
          busy={busy}
          onSelect={consoleState.select}
          onScenario={consoleState.setScenario}
          onAdd={consoleState.addProfile}
          onRemove={consoleState.removeSelected}
        />
        <DeviceMonitor
          selected={consoleState.selected}
          status={consoleState.status}
          reading={consoleState.reading}
        >
          {consoleState.selected && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => consoleState.run("test")}
                >
                  <Plug aria-hidden="true" /> Testar conexão
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || consoleState.status !== "connected"}
                  onClick={() => consoleState.run("read")}
                >
                  <Activity aria-hidden="true" /> Ler agora
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || consoleState.status === "disconnected"}
                  onClick={() => consoleState.run("reconnect")}
                >
                  <RefreshCw aria-hidden="true" /> Reconectar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || consoleState.status !== "connected"}
                  onClick={() => consoleState.run("disconnect")}
                >
                  <Unplug aria-hidden="true" /> Desconectar
                </Button>
              </div>
              {busy && (
                <p role="status" className="text-sm text-muted-foreground">
                  Operação em andamento…
                </p>
              )}
            </div>
          )}
          {consoleState.error && (
            <Alert variant="destructive">
              <AlertDescription>{consoleState.error}</AlertDescription>
            </Alert>
          )}
        </DeviceMonitor>
      </div>
      {!consoleState.storageAvailable && (
        <Alert variant="destructive">
          <AlertDescription>
            O armazenamento do navegador está indisponível. Os dados desta tela
            duram até você sair da página.
          </AlertDescription>
        </Alert>
      )}
      <DeviceCalibrationReview
        reading={consoleState.reading}
        drafts={drafts}
        reviews={reviews}
      />
      <DeviceHistory events={consoleState.workspace.events} />
    </>
  );
}
