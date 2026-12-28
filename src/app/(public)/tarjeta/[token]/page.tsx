import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/layout/site-header";
import { PageTransition, RevealTransition } from "@/components/layout/page-transition";
import { buttonClasses } from "@/components/ui/button";
import { getLoyaltyCard } from "@/modules/loyalty";
import { verifyLoyaltyCardToken } from "@/modules/loyalty/card-link";
import { LoyaltyCardSkeleton, LoyaltyCardView } from "@/modules/loyalty/components/loyalty-card-view";

export const metadata: Metadata = {
  title: "Mi tarjeta",
  // Link privado: que no lo indexe nadie.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Tarjeta por link privado (solo lectura, sin código). */
export default function TarjetaPorLinkPage({ params }: PageProps<"/tarjeta/[token]">) {
  return (
    <PageTransition>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
        <SiteHeader backHref="/" backLabel="Inicio" />
        <Suspense fallback={<LoyaltyCardSkeleton />}>
          <RevealTransition>
            <TarjetaPorLink params={params} />
          </RevealTransition>
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function TarjetaPorLink({ params }: { params: PageProps<"/tarjeta/[token]">["params"] }) {
  const { token } = await params;
  const customerId = verifyLoyaltyCardToken(token);
  await connection(); // la tarjeta usa la hora actual (próximo turno, aviso de ausencia)
  const card = customerId ? await getLoyaltyCard(customerId) : null;

  if (!card) {
    return (
      <div className="flex flex-col gap-6 pt-6">
        <div className="flex flex-col gap-3">
          <p className="text-overline text-ink-muted">Tarjeta de cortes</p>
          <h1 className="text-display-l text-ink">Este link no anda</h1>
          <p className="text-body text-ink-muted">
            Puede que esté incompleto o que ya no sea válido. Entrá con tu celular.
          </p>
        </div>
        <Link href="/tarjeta" className={buttonClasses({ size: "lg", block: true })}>
          Entrar con mi celular
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1 className="sr-only">Mi tarjeta de cortes</h1>
      <LoyaltyCardView card={card} />
    </>
  );
}
