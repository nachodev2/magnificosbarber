import { IntroSplash } from "@/components/brand/intro-splash";
import { DeviceBridge } from "@/components/stage/device-bridge";
import { StageGate } from "@/components/stage/stage-gate";
import { stageScript } from "@/lib/stage";

/**
 * Páginas públicas: la intro con el logotipo sale una vez por visita, tape lo que esté cargando.
 * En la compu, todo esto se muestra adentro de un iPhone (StageGate).
 */
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: stageScript }} />
      <StageGate>
        <IntroSplash />
        <DeviceBridge />
        {children}
      </StageGate>
    </>
  );
}
