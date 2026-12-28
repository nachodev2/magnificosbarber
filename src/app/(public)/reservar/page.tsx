import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { LogoTransition, PageTransition, RevealTransition } from "@/components/layout/page-transition";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { BookingFlow } from "@/modules/booking/components/booking-flow";
import { getBookingCatalog, hasActiveRewardAppointment } from "@/modules/booking/queries";
import { canRedeemFree, getLoyaltyProgram } from "@/modules/loyalty";
import { getCustomerSession } from "@/modules/otp";
import { availablePaymentMethods } from "@/modules/payments";

export const metadata: Metadata = {
  title: "Sacar turno",
  description: "Elegí servicio, día y horario en Magníficos Barber.",
};

export default function ReservarPage() {
  return (
    <PageTransition>
      <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-6 sm:px-6 sm:pt-10">
        <Link
          href="/"
          aria-label="Magníficos Barber, ir al inicio"
          className="absolute top-6 right-4 rounded-md sm:top-10 sm:right-6 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        >
          <LogoTransition>
            <Logo variant="wordmark" title="" className="h-auto w-24 text-primary" />
          </LogoTransition>
        </Link>
        <Suspense fallback={<BookingSkeleton />}>
          <RevealTransition>
            <BookingLoader />
          </RevealTransition>
        </Suspense>
      </main>
    </PageTransition>
  );
}

async function BookingLoader() {
  await connection(); // lee la base y la hora actual: queda fuera del shell estático
  const [catalog, customer, settings] = await Promise.all([getBookingCatalog(), getCustomerSession(), getSettings()]);
  const program = await getLoyaltyProgram();
  const freeEligible = customer
    ? (await canRedeemFree(customer.customerId)) && !(await hasActiveRewardAppointment(customer.customerId))
    : false;
  return (
    <BookingFlow
      services={catalog.services}
      barbers={catalog.barbers}
      freeEligible={freeEligible}
      program={program}
      rescheduleNoticeMinutes={settings.booking_reschedule_notice_minutes}
      allowFullPayment={settings.booking_allow_full_payment}
      paymentMethods={availablePaymentMethods(settings)}
      maxCompanions={settings.booking_max_companions}
      mpSurchargePercent={settings.mp_surcharge_percent}
      windowDays={Math.min(settings.booking_window_days, 31)}
    />
  );
}

/** Mismas medidas que el primer paso: cuando llegan los servicios no salta nada. */
function BookingSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Cargando">
      <div className="flex flex-col gap-5">
        <div className="h-11" />
        <div className="flex h-5 items-center">
          <Skeleton className="h-1.5 w-full" />
        </div>
      </div>
      <div className="flex flex-col gap-6">
        <h1 className="text-display-l text-ink">¿Qué te hacés?</h1>
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="-ml-4 h-20 w-[calc(100%+1rem)] rounded-r-full sm:ml-0 sm:w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
