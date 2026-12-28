import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageTransition, RevealTransition } from "@/components/layout/page-transition";
import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import { getLoyaltyCard, getLoyaltyProgram, programSummary, type LoyaltyProgram } from "@/modules/loyalty";
import { LoyaltyCardSkeleton, LoyaltyCardView } from "@/modules/loyalty/components/loyalty-card-view";
import { getCustomerSession } from "@/modules/otp";
import { CustomerIdentify } from "@/modules/otp/components/customer-identify";
import { salirDeLaTarjeta } from "./actions";

export const metadata: Metadata = {
  title: "Mi tarjeta",
  description: "Tus cortes en Magníficos Barber: juntá cortes y ganá tu beneficio.",
};

export default function TarjetaPage() {
  return (
    <PageTransition>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
        <SiteHeader backHref="/" backLabel="Inicio" />
        <Suspense fallback={<LoyaltyCardSkeleton />}>
          <RevealTransition>
            <TarjetaContent />
          </RevealTransition>
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function TarjetaContent() {
  const session = await getCustomerSession();
  if (!session) return <Acceso program={await getLoyaltyProgram()} />;

  await connection(); // la tarjeta usa la hora actual (próximo turno, aviso de ausencia)
  const card = await getLoyaltyCard(session.customerId, { limited: true });
  if (!card) return <Acceso program={await getLoyaltyProgram()} />;

  return (
    <>
      <h1 className="sr-only">Mi tarjeta de cortes</h1>
      <LoyaltyCardView
        card={card}
        footer={
          <section aria-label="Salir" className="flex flex-col gap-2 border-t border-line pt-8">
            <form action={salirDeLaTarjeta}>
              <Button type="submit" variant="ghost" block className="text-ink-muted">
                <LogOut aria-hidden="true" className="size-4" />
                Salir
              </Button>
            </form>
            <p className="text-center text-caption text-ink-muted">En este celular no queda nada guardado.</p>
          </section>
        }
      />
    </>
  );
}

function Acceso({ program }: { program: LoyaltyProgram }) {
  return (
    <div className="flex flex-col gap-8 pt-6">
      <div className="flex flex-col gap-3">
        <p className="text-overline text-ink-muted">Tarjeta de cortes</p>
        <h1 className="text-display-l text-ink">
          Tus cortes,
          <br />
          en el celu
        </h1>
        <p className="text-body text-ink-muted">
          {programSummary(program)}. Poné tu celular y la ves: sin contraseña ni
          cuenta.
        </p>
      </div>
      <CustomerIdentify submitLabel="Ver mi tarjeta" />
    </div>
  );
}
