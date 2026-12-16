import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Showcase } from "./showcase";

export const metadata: Metadata = { title: "Componentes", robots: { index: false } };

/** Vitrina de componentes base. Solo en desarrollo: en producción da 404. */
export default function UiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Showcase />;
}
