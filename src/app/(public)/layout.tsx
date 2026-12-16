import { IntroSplash } from "@/components/brand/intro-splash";

/** Páginas públicas: la intro con el logotipo sale una vez por visita, tape lo que esté cargando. */
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <IntroSplash />
      {children}
    </>
  );
}
