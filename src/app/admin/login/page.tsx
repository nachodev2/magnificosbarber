import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar al panel", robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-4 py-12">
      <Logo className="h-auto w-36 text-primary" />
      <div className="flex flex-col gap-2">
        <h1 className="text-display-l text-ink">Panel</h1>
        <p className="text-body text-ink-muted">Ingresá con tu mail y contraseña.</p>
      </div>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
