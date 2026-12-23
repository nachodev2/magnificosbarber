import { ArrowLeft, LogOut } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getLoyaltyCard, getLoyaltyCardPath, getLoyaltyProgram, programSummary, type LoyaltyProgram } from "@/modules/loyalty";
import { CopyLinkButton } from "@/modules/loyalty/components/copy-link-button";
import { LoyaltyCardSkeleton, LoyaltyCardView } from "@/modules/loyalty/components/loyalty-card-view";
import { getCustomerSession } from "@/modules/otp";
import { PhoneVerification } from "@/modules/otp/components/phone-verification";
import { salirDeLaTarjeta } from "./actions";

export const metadata: Metadata = {
  title: "Mi tarjeta",
  description: "Tus cortes en Magníficos Barber: juntá cortes y ganá tu beneficio.",
};

export default function TarjetaPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <Link
        href="/"
        className="-ml-2 inline-flex h-11 w-fit items-center gap-2 rounded-md px-2 text-label text-ink-muted transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:text-ink active:scale-[0.97]"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Inicio
      </Link>
      <Suspense fallback={<LoyaltyCardSkeleton />}>
        <TarjetaContent />
      </Suspense>
    </main>
  );
}

async function TarjetaContent() {
  const session = await getCustomerSession();
  if (!session) return <Acceso program={await getLoyaltyProgram()} />;

  await connection(); // la tarjeta usa la hora actual (próximo turno, aviso de ausencia)
  const card = await getLoyaltyCard(session.customerId);
  if (!card) return <Acceso program={await getLoyaltyProgram()} />;

  return (
    <>
      <h1 className="sr-only">Mi tarjeta de cortes</h1>
      <LoyaltyCardView
        card={card}
        footer={
          <section aria-labelledby="link-privado" className="flex flex-col gap-3 border-t border-line pt-8">
            <div className="flex flex-col gap-1">
              <h2 id="link-privado" className="text-title text-ink">
                Entrá sin código la próxima vez
              </h2>
              <p className="text-body text-ink-muted">
                Guardá tu link privado en favoritos. Es solo tuyo: no lo compartas.
              </p>
            </div>
            <CopyLinkButton path={getLoyaltyCardPath(session.customerId)} />
            <form action={salirDeLaTarjeta}>
              <Button type="submit" variant="ghost" block className="text-ink-muted">
                <LogOut aria-hidden="true" className="size-4" />
                Salir en este celular
              </Button>
            </form>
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
          {programSummary(program)}. Poné tu celular y te mandamos un código por mail: sin
          contraseña ni cuenta.
        </p>
      </div>
      <PhoneVerification submitLabel="Ver mi tarjeta" />
    </div>
  );
}
