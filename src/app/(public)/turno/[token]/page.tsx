import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { AppointmentView } from "@/modules/booking/components/appointment-view";
import { getAppointmentDetails, getLatestDepositPreference } from "@/modules/booking/details";
import { checkoutUrl } from "@/modules/payments";

export const metadata: Metadata = {
  title: "Tu turno",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function TurnoPage({ params, searchParams }: PageProps<"/turno/[token]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <Link
        href="/"
        aria-label="Magníficos Barber, ir al inicio"
        className="w-fit rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
      >
        <Logo variant="wordmark" title="" className="h-5 w-auto text-primary" />
      </Link>
      <Suspense fallback={<TurnoSkeleton />}>
        <TurnoLoader params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function TurnoLoader({ params, searchParams }: Pick<PageProps<"/turno/[token]">, "params" | "searchParams">) {
  await connection(); // lee la base y la hora actual: queda fuera del shell estático
  const { token } = await params;
  const { pago } = await searchParams;
  if (!/^[\w-]{20,100}$/.test(token)) notFound();

  const appointment = await getAppointmentDetails({ token });
  if (!appointment) notFound();

  const [settings, preference] = await Promise.all([
    getSettings(),
    appointment.status === "pendiente_pago" ? getLatestDepositPreference(appointment.id) : null,
  ]);

  return (
    <AppointmentView
      token={token}
      appointment={{
        status: appointment.status,
        startsAt: appointment.startsAt.toISOString(),
        holdExpiresAt: appointment.holdExpiresAt?.toISOString() ?? null,
        isFree: appointment.isFree,
        discountPercent: appointment.discountPercent,
        priceArs: appointment.priceArs,
        depositArs: appointment.depositArs,
        serviceName: appointment.serviceName,
        durationMin: appointment.durationMin,
        barberName: appointment.barberName,
        customerName: appointment.customerName,
      }}
      payUrl={preference?.preferenceId ? checkoutUrl(preference.preferenceId) : null}
      paymentReturn={pago === "ok" ? "ok" : pago === "error" ? "error" : null}
      address={settings.business_address || null}
      rescheduleNoticeMinutes={settings.booking_reschedule_notice_minutes}
    />
  );
}

function TurnoSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando tu turno">
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-48" />
    </div>
  );
}
