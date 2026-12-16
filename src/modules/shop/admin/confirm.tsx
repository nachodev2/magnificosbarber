"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

/**
 * Botón que pide confirmación en una hoja antes de una acción destructiva o que no se
 * puede deshacer. La acción corre en una transición y muestra el spinner en el botón final.
 */
export function ConfirmButton({
  title,
  description,
  confirmLabel,
  onConfirm,
  children,
  tone = "danger",
  ...buttonProps
}: Omit<ButtonProps, "onClick"> & {
  title: string;
  description?: string;
  confirmLabel: string;
  onConfirm: () => Promise<unknown>;
  tone?: "danger" | "primary";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button {...buttonProps} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <Sheet open={open} onOpenChange={(o) => !pending && setOpen(o)} title={title} description={description}>
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
            Volver
          </Button>
          <Button
            variant={tone}
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                await onConfirm();
                setOpen(false);
              })
            }
          >
            {confirmLabel}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
