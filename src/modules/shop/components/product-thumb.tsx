import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Foto del producto o, si no tiene, la inicial en la tipografía de la marca sobre fondo
 * hundido. Nada de íconos genéricos ni ilustraciones.
 * `unoptimized`: las fotos ya llegan achicadas desde el panel (≈1600 px) y así no hace falta
 * configurar dominios remotos.
 */
export function ProductThumb({
  name,
  image,
  className,
  sizes,
  priority,
}: {
  name: string;
  image: { url: string; alt: string } | null;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-surface-sunken", className)}>
      {image ? (
        <Image
          src={image.url}
          alt={image.alt || name}
          fill
          unoptimized
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center font-display text-[2.5em] font-extrabold uppercase text-ink-muted/40 select-none"
        >
          {name.trim().charAt(0)}
        </span>
      )}
    </div>
  );
}
