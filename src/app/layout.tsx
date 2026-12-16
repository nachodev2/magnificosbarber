import type { Metadata, Viewport } from "next";
import { Archivo, Big_Shoulders } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  display: "swap",
});

// "Big Shoulders Display" ahora vive en Google Fonts como "Big Shoulders" (variable, con eje opsz).
const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  fallback: ["Arial Narrow", "sans-serif"],
  adjustFontFallback: false,
  subsets: ["latin"],
  display: "swap",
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
  themeColor: "#efe9e1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      data-theme="hueso"
      data-host-badge={process.env.NETLIFY ? "" : undefined}
      className={`${archivo.variable} ${bigShoulders.variable}`}
    >
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
