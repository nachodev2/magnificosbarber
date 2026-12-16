"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Al volver de Mercado Pago el webhook puede tardar unos segundos. Mientras el pedido siga
 * esperando el pago, refresca la página cada 3 s (hasta 2 minutos).
 */
export function OrderAutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      if (n > 40) window.clearInterval(id);
      else router.refresh();
    }, 3000);
    return () => window.clearInterval(id);
  }, [active, router]);
  return null;
}
