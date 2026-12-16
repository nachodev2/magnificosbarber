"use client";

import { useState } from "react";
import { deleteProduct } from "./actions";
import { ConfirmButton } from "./confirm";

export function DeleteProductButton({ id, name }: { id: string; name: string }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <ConfirmButton
        variant="secondary"
        className="text-danger"
        title={`¿Borrar "${name}"?`}
        description="No se puede deshacer."
        confirmLabel="Borrar"
        onConfirm={async () => {
          const res = await deleteProduct(id);
          if (res && !res.ok) setMessage(res.message);
        }}
      >
        Borrar producto
      </ConfirmButton>
      {message ? (
        <p role="status" className="text-caption text-ink-muted">
          {message}
        </p>
      ) : null}
    </>
  );
}
