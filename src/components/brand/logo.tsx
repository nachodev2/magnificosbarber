import { useId, type SVGProps } from "react";
import { LockupPaths, LockupViewBox } from "./_paths/lockup";
import { WordmarkPaths, WordmarkViewBox } from "./_paths/wordmark";

type LogoProps = Omit<SVGProps<SVGSVGElement>, "viewBox"> & {
  /** "lockup" = MAGNÍFICOS + BARBER · "wordmark" = solo MAGNÍFICOS */
  variant?: "lockup" | "wordmark";
  /** Texto accesible. Pasá "" si el logo es decorativo (ej. hay un h1 al lado). */
  title?: string;
};

/**
 * Logotipo dibujado a medida. Toma el color del texto (`currentColor`),
 * así que se tiñe con clases: <Logo className="h-10 text-primary" />.
 * Fuente: /mnt/project-files/identidad/logo-svg (SVG originales en public/brand).
 */
export function Logo({ variant = "lockup", title = "Magníficos Barber", ...props }: LogoProps) {
  const uid = useId().replace(/:/g, "");
  const decorative = title === "";
  const Paths = variant === "lockup" ? LockupPaths : WordmarkPaths;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={variant === "lockup" ? LockupViewBox : WordmarkViewBox}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : title}
      {...props}
    >
      <Paths uid={uid} />
    </svg>
  );
}
