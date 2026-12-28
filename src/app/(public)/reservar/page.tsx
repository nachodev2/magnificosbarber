import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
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
    <main className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-6 sm:px-6 sm:pt-10">
      <Link
        href="/"
        aria-label="Magníficos Barber, ir al inicio"
        className="absolute top-6 right-4 rounded-md sm:top-10 sm:right-6 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
      >
        <Logo variant="wordmark" title="" className="h-auto w-24 text-primary" />
      </Link>
      <Suspense fallback={<BookingSkeleton />}>
        <BookingLoader />
      </Suspense>
    </main>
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

function BookingSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Cargando">
      <Skeleton className="h-11" />
      <Skeleton className="h-10 w-2/3" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-18" />
        <Skeleton className="h-18" />
        <Skeleton className="h-18" />
      </div>
    </div>
  );
}
