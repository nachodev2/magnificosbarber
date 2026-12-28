import type { Metadata, Viewport } from "next";
import { Archivo, Big_Shoulders, Schibsted_Grotesk } from "next/font/google";
import { Providers } from "@/components/providers";
import { THEME_BAR_COLOR, themeInitScript } from "@/lib/theme";
import "./globals.css";

// Letra de toda la app.
const schibsted = Schibsted_Grotesk({
  variable: "--font-schibsted",
  subsets: ["latin"],
  display: "swap",
});

// Archivo y Big Shoulders quedan solo para la tarjeta de cortes, que mantiene su diseño.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

// "Big Shoulders Display" ahora vive en Google Fonts como "Big Shoulders" (variable, con eje opsz).
const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  fallback: ["Arial Narrow", "sans-serif"],
  adjustFontFallback: false,
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "Magníficos Barber · Turnos",
    template: "%s · Magníficos Barber",
  },
  description: "Sacá tu turno en Magníficos Barber, Tucumán.",
  applicationName: "Magníficos Barber",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_BAR_COLOR.hueso },
    { media: "(prefers-color-scheme: dark)", color: THEME_BAR_COLOR.bordo },
  ],
  width: "device-width",
  initialScale: 1,
  // La página llega hasta abajo de la barra del sistema (la de "volver al inicio").
  viewportFit: "cover",
  // Android: el teclado achica la pantalla en vez de taparla (iOS lo maneja KeyboardInset).
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      data-theme="hueso"
      suppressHydrationWarning
      data-host-badge={process.env.NETLIFY ? "" : undefined}
      className={`${schibsted.variable} ${archivo.variable} ${bigShoulders.variable}`}
    >
      <head>
        {/* Tema antes de pintar: sin parpadeo de claro a oscuro. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
