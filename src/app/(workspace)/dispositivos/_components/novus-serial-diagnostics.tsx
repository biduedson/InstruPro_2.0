"use client";

import { useRef, useState, type FormEvent } from "react";
import { Plug } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  createN1200ProcessQuery,
  decodeN1200ProcessValue,
} from "@/lib/device-bridge/novus-n1200";
import {
  createFieldLoggerChannelQuery,
  decodeFieldLoggerChannelValue,
  FIELDLOGGER_CHANNELS,
} from "@/lib/device-bridge/novus-fieldlogger";
import {
  getModbusRtuSerialAccess,
  readModbusRtuSerialFrame,
} from "@/lib/device-bridge/modbus-rtu-serial";
import { createNovusCalibrationReading } from "@/lib/device-bridge/novus-calibration-reading";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import {
  DeviceCalibrationReview,
  type DraftChoice,
} from "./device-calibration-review";
import { formatDeviceMeasurement } from "../_lib/device-workspace";

type Result = {
  message: string;
  failed?: boolean;
  capture?: DeviceReading | null;
};
const decimalPlaces = [0, 1, 2, 3] as const;
const speeds = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];

type Props = { model: "N1200" | "FieldLogger"; drafts: DraftChoice[] | null };

export function NovusSerialDiagnostics({ model, drafts }: Props) {
  const isFieldLogger = model === "FieldLogger";
  const [mode, setMode] = useState("temperature");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const running = useRef(false);

  async function checkPort(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    setResult(null);
    const access = getModbusRtuSerialAccess();
    if (!access) {
      setResult({
        failed: true,
        message:
          "Abra o InstruPro por HTTPS ou localhost no Chrome ou Edge com suporte a Web Serial.",
      });
      return;
    }

    const data = new FormData(event.currentTarget);
    const address = Number(data.get("address"));
    const baudRate = Number(data.get("speed"));
    const parity = data.get("parity");
    const unit = String(data.get("unit") ?? "").trim();
    const channel = Number(data.get("channel"));
    const stopBits = data.get("stopBits") === "2" ? 2 : 1;
    const decimals = decimalPlaces.find(
      (value) => String(value) === data.get("decimals"),
    );
    if (
      (parity !== "none" && parity !== "even" && parity !== "odd") ||
      !speeds.includes(baudRate) ||
      !Number.isInteger(address) ||
      address < 1 ||
      address > 247 ||
      (isFieldLogger
        ? !FIELDLOGGER_CHANNELS.some((item) => item === channel) || !unit
        : mode === "linear" && (decimals === undefined || !unit))
    ) {
      setResult({
        failed: true,
        message:
          "Confira os parâmetros da porta e a escala antes de continuar.",
      });
      return;
    }

    running.current = true;
    setBusy(true);
    try {
      const query = isFieldLogger
        ? createFieldLoggerChannelQuery(address, channel)
        : createN1200ProcessQuery(address);
      const port = await access.requestPort();
      const frame = await readModbusRtuSerialFrame(
        port,
        { baudRate, parity, stopBits },
        query,
      );
      const scale =
        mode === "linear" && decimals !== undefined
          ? { kind: "linear" as const, decimals, unit }
          : {
              kind: "temperature" as const,
              unit: unit === "°F" ? ("°F" as const) : ("°C" as const),
            };
      const reading = isFieldLogger
        ? { value: decodeFieldLoggerChannelValue(frame, address), unit }
        : decodeN1200ProcessValue(frame, address, scale);
      setResult({
        message:
          "Resposta recebida. Compare com o visor do aparelho: " +
          formatDeviceMeasurement(reading),
        capture: createNovusCalibrationReading(model, channel, reading),
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Falha na leitura da porta COM.";
      setResult(
        error instanceof DOMException && error.name === "NotFoundError"
          ? { message: "Nenhuma porta foi selecionada." }
          : { failed: true, message },
      );
    } finally {
      setBusy(false);
      running.current = false;
    }
  }

  return (
    <>
      <Card className="px-4" aria-labelledby="novus-serial">
        <div>
          <CardTitle>
            <h2 id="novus-serial">Teste pela porta COM · piloto</h2>
          </CardTitle>
          <CardDescription className="mt-1">
            Validação com aparelho físico pendente.{" "}
            {isFieldLogger
              ? "Use uma interface RS-485 com o FieldLogger configurado para responder a consultas Modbus. Confira a unidade configurada no canal."
              : "Use os parâmetros exibidos no N1200. A consulta lê a variável de processo e exibe o resultado para conferência."}
          </CardDescription>
        </div>
        <form
          onSubmit={checkPort}
          onChange={() => setResult(null)}
          className="space-y-4"
        >
          <FieldSet
            disabled={busy}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <Field>
              <FieldLabel htmlFor="novus-address">Endereço Modbus</FieldLabel>
              <Input
                id="novus-address"
                name="address"
                type="number"
                min={1}
                max={247}
                defaultValue={1}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="novus-speed">Velocidade (bps)</FieldLabel>
              <NativeSelect
                id="novus-speed"
                name="speed"
                defaultValue="9600"
                className="w-full"
              >
                {speeds.map((speed) => (
                  <NativeSelectOption key={speed} value={speed}>
                    {speed}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="novus-parity">Paridade</FieldLabel>
              <NativeSelect
                id="novus-parity"
                name="parity"
                defaultValue="none"
                className="w-full"
              >
                <NativeSelectOption value="none">
                  Sem paridade
                </NativeSelectOption>
                <NativeSelectOption value="even">Par</NativeSelectOption>
                <NativeSelectOption value="odd">Ímpar</NativeSelectOption>
              </NativeSelect>
            </Field>
            {isFieldLogger && (
              <>
                <Field>
                  <FieldLabel htmlFor="novus-stop">Bits de parada</FieldLabel>
                  <NativeSelect
                    id="novus-stop"
                    name="stopBits"
                    defaultValue="1"
                    className="w-full"
                  >
                    <NativeSelectOption value="1">1</NativeSelectOption>
                    <NativeSelectOption value="2">2</NativeSelectOption>
                  </NativeSelect>
                </Field>
                <Field>
                  <FieldLabel htmlFor="novus-channel">
                    Canal analógico
                  </FieldLabel>
                  <NativeSelect
                    id="novus-channel"
                    name="channel"
                    className="w-full"
                  >
                    {FIELDLOGGER_CHANNELS.map((channel) => (
                      <NativeSelectOption key={channel} value={channel}>
                        Canal {channel}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              </>
            )}
            {!isFieldLogger && (
              <Field>
                <FieldLabel htmlFor="novus-mode">Tipo de entrada</FieldLabel>
                <NativeSelect
                  id="novus-mode"
                  value={mode}
                  onChange={(event) => setMode(event.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="temperature">
                    Temperatura
                  </NativeSelectOption>
                  <NativeSelectOption value="linear">
                    Sinal linear
                  </NativeSelectOption>
                </NativeSelect>
              </Field>
            )}
            <Field key={mode}>
              <FieldLabel htmlFor="novus-unit">Unidade configurada</FieldLabel>
              {isFieldLogger || mode === "linear" ? (
                <Input
                  id="novus-unit"
                  name="unit"
                  placeholder="Ex. bar"
                  maxLength={16}
                  required
                />
              ) : (
                <NativeSelect id="novus-unit" name="unit" className="w-full">
                  <NativeSelectOption value="°C">°C</NativeSelectOption>
                  <NativeSelectOption value="°F">°F</NativeSelectOption>
                </NativeSelect>
              )}
            </Field>
            {!isFieldLogger && mode === "linear" && (
              <Field>
                <FieldLabel htmlFor="novus-decimals">
                  Casas decimais no aparelho
                </FieldLabel>
                <NativeSelect
                  id="novus-decimals"
                  name="decimals"
                  className="w-full"
                >
                  {decimalPlaces.map((value) => (
                    <NativeSelectOption key={value} value={value}>
                      {value}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </FieldSet>
          <Button type="submit" disabled={busy}>
            <Plug aria-hidden="true" />{" "}
            {busy ? "Consultando…" : "Selecionar porta e ler"}
          </Button>
        </form>
        {result &&
          (result.failed ? (
            <Alert role="alert" variant="destructive">
              <AlertDescription>{result.message}</AlertDescription>
            </Alert>
          ) : (
            <p className="text-sm" role="status">
              {result.message}
            </p>
          ))}
        {result?.capture === null && (
          <p className="text-sm text-muted-foreground">
            A unidade informada está disponível apenas para diagnóstico.
          </p>
        )}
      </Card>
      {result?.capture && (
        <DeviceCalibrationReview
          key={result.capture.id}
          serial
          reading={result.capture}
          drafts={drafts}
        />
      )}
    </>
  );
}
