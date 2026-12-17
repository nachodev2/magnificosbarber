import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/format";
import { formatPercent, surchargedTotal } from "../surcharge";

/**
 * Aviso al pie de cada cobro: los precios de la app son los del local y en Mercado Pago se suman
 * comisiones del servicio e impuestos. Muestra el total exacto que se va a ver en MP.
 * Con recargo 0 no muestra nada.
 */
export function MpFeeNote({
  items,
  percent,
  className,
}: {
  items: { unitPriceArs: number; quantity: number }[];
  percent: number;
  className?: string;
}) {
  if (percent <= 0) return null;
  const total = surchargedTotal(items, percent);
  return (
    <p className={cn("text-center text-caption text-ink-muted", className)}>
      En Mercado Pago se suma un {formatPercent(percent)} de comisiones del servicio e impuestos: vas a pagar{" "}
      <span className="font-semibold whitespace-nowrap text-ink tabular-nums">{formatArs(total)}</span>.
    </p>
  );
}
