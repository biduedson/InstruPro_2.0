"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { InstrumentInput } from "../_lib/instrument-schema";
import { InstrumentForm } from "./instrument-form";

type Props = {
  mode: "create" | "edit";
  id?: string;
  workspaceUnitId?: string;
  initial?: InstrumentInput;
  label?: string;
  variant?: "default" | "outline";
  className?: string;
  showIcon?: boolean;
};

export function InstrumentFormDialog({
  mode,
  id,
  workspaceUnitId,
  initial,
  label,
  variant = "default",
  className,
  showIcon = true,
}: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant={variant}
        className={className}
        onClick={() => setOpen(true)}
      >
        {showIcon && <Plus aria-hidden="true" />}
        {label ??
          (mode === "create" ? "Novo instrumento" : "Editar instrumento")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "create" ? "Novo instrumento" : "Editar instrumento"}
            </DialogTitle>
            <DialogDescription>
              Identificação e parâmetros técnicos do instrumento.
            </DialogDescription>
          </DialogHeader>
          <InstrumentForm
            mode={mode}
            id={id}
            workspaceUnitId={workspaceUnitId}
            initial={initial}
            onSuccess={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
