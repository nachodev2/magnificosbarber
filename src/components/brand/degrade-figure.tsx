import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * La figura del inicio: un degradé visto de atrás, con la capa de la barbería. La cabeza es
 * public/brand/degrade.svg (igual en los dos temas); la capa se dibuja acá porque toma el color
 * del bloque .mb-field que va pegado abajo. Los hombros se abren más allá del viewBox para que
 * lleguen al borde en cualquier ancho. Es decorativa.
 */
export function DegradeFigure({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("mb-hero-figure aspect-[390/440]", className)}>
      <Image src="/brand/degrade.svg" alt="" fill unoptimized priority />
      <svg viewBox="0 0 390 440" className="mb-field absolute inset-0 size-full overflow-visible bg-transparent!">
        <path
          d="M126 352C150 370 240 370 264 352L272 376C340 394 400 404 470 420C520 431 570 440 640 440V480H-250V440C-180 440 -130 431 -80 420C-10 404 50 394 118 376Z"
          fill="var(--mb-surface)"
        />
        <path d="M126 352C150 370 240 370 264 352L268 368C240 386 150 386 122 368Z" fill="var(--mb-ink)" />
      </svg>
    </div>
  );
}
