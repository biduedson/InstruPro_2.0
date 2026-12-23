"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ClipboardCheck, Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  reviewAutomaticReadings,
  type AutomaticReadingMatch,
} from "../_lib/calibration-automatic-readings";
import type { CalibrationDraftPoint } from "../_lib/calibration-schema";

type Props = {
  points: CalibrationDraftPoint[];
  unit: string;
  onApply: (matches: AutomaticReadingMatch[]) => void;
};

export function CalibrationAutomaticReadings({ points, unit, onApply }: Props) {
  const [input, setInput] = useState("");
  const [reviewed, setReviewed] = useState("");
  const [notice, setNotice] = useState("");
  const review = reviewed
    ? reviewAutomaticReadings(reviewed, points, unit)
    : null;
  const examplePoint = points[0];
  const example = JSON.stringify(
    {
      unit,
      source: "Identificação do leitor",
      readings: [
        {
          phase: examplePoint?.phase,
          cycle: examplePoint?.cycle,
          reference: examplePoint?.reference,
          point_index: examplePoint?.point_index,
          repetition: examplePoint?.repetition,
          indicated: examplePoint?.reference,
          captured_at: "2026-01-01T10:00:00-03:00",
        },
      ],
    },
    null,
    2,
  );

  return (
    <Collapsible className="mt-4 rounded-md border border-border p-3">
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="group h-auto min-h-8 whitespace-normal w-full justify-start text-left"
          />
        }
      >
        <ChevronDown
          aria-hidden="true"
          className="motion-safe:transition-transform group-aria-expanded:rotate-180"
        />
        Importar leituras capturadas
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted className="mt-3 space-y-3">
        <FieldLabel htmlFor="calibration-capture-json">
          Captura em JSON
        </FieldLabel>
        <Textarea
          id="calibration-capture-json"
          rows={5}
          value={input}
          maxLength={65536}
          onChange={(event) => {
            setInput(event.target.value);
            setReviewed("");
            setNotice("");
          }}
          className="font-mono"
        />
        <Collapsible>
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="group h-auto min-h-8 whitespace-normal max-w-full justify-start text-left text-muted-foreground"
              />
            }
          >
            <ChevronDown
              aria-hidden="true"
              className="motion-safe:transition-transform group-aria-expanded:rotate-180"
            />
            Ver formato para a grade atual
          </CollapsibleTrigger>
          <CollapsibleContent>
            <pre className="mt-2 overflow-auto rounded-md bg-muted p-3">
              {example}
            </pre>
          </CollapsibleContent>
        </Collapsible>
        <Button
          type="button"
          variant="outline"
          disabled={!input.trim()}
          onClick={() => setReviewed(input)}
        >
          <ClipboardCheck aria-hidden="true" /> Revisar leituras
        </Button>
        {review?.status === "error" && (
          <Alert variant="destructive">
            <AlertDescription>{review.message}</AlertDescription>
          </Alert>
        )}
        {review?.status === "success" && (
          <div className="space-y-2">
            <ul className="max-h-48 list-disc space-y-1 overflow-auto pl-5">
              {review.matches.map((match) => {
                const point = points[match.index];
                return (
                  <li key={match.index}>
                    {point.phase} · {point.cycle} · {point.reference} {unit}
                    {point.repetition !== undefined && (
                      <> · repetição {point.repetition}</>
                    )}
                    {" → "}
                    {match.indicated} {unit} · {match.origin.source}
                    {point.indicated !== null && (
                      <>
                        {" "}
                        · substitui {point.indicated} {unit}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            <Button
              type="button"
              onClick={() => {
                onApply(review.matches);
                setNotice(
                  `Leituras aplicadas (${review.matches.length}). Salve o rascunho para retomá-las depois.`,
                );
                setInput("");
                setReviewed("");
              }}
            >
              <Check aria-hidden="true" /> Confirmar leituras
            </Button>
          </div>
        )}
        {notice && (
          <Alert role="status">
            <AlertDescription className="text-success">
              {notice}
            </AlertDescription>
          </Alert>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
