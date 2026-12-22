import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Props = {
  trigger: ReactNode;
  triggerVariant?: "default" | "outline" | "ghost";
  title: string;
  description: string;
  children: ReactNode;
};

export function UnitAccessDialog({
  trigger,
  triggerVariant = "outline",
  title,
  description,
  children,
}: Props) {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant={triggerVariant} />}>
        {trigger}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
