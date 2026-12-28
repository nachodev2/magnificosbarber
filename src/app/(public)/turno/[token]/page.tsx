import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { AppointmentView } from "@/modules/booking/components/appointment-view";
import { formatArsCents } from "@/lib/format";
import { whatsappLink } from "@/lib/whatsapp";
import { getGroup, manageUrl } from "@/modules/booking";
import { getAppointmentDetails, getLatestDepositPreference } from "@/modules/booking/details";
import { whenText } from "@/modules/booking/display";
import { autoConfirmActive, checkoutUrl, getTransferPayment, transferDueCents } from "@/modules/payments";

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

  const waiting = appointment.status === "pendiente_pago";
  const [settings, preference, transfer, automatic, group] = await Promise.all([
    getSettings(),
    waiting ? getLatestDepositPreference(appointment.leadId) : null,
    waiting ? getTransferPayment({ kind: "sena", appointmentId: appointment.leadId }) : null,
    autoConfirmActive(),
    appointment.groupId ? getGroup(appointment) : [],
  ]);
  const due = transfer ? transferDueCents(transfer) : 0;
  const people = group.length > 1 ? ` para ${group.length} personas` : "";
  const message = [
    `Hola! Soy ${appointment.customerName ?? "un cliente"}. Reservé ${appointment.serviceName}${people} ${whenText(appointment.startsAt)}.`,
    transfer ? `La transferencia es de ${formatArsCents(due)}.` : null,
    `Mi turno: ${manageUrl(appointment.id, true)}`,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <AppointmentView
      token={token}
      appointment={{
        status: appointment.status,
        startsAt: appointment.startsAt.toISOString(),
        holdExpiresAt: appointment.holdExpiresAt?.toISOString() ?? null,
        isFree: appointment.isFree,
        discountPercent: appointment.discountPercent,
        rewardText: appointment.rewardText,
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
      transfer={
        transfer?.status === "pending" && appointment.holdExpiresAt
          ? {
              alias: settings.transfer_alias,
              cbu: settings.transfer_cbu,
              holder: settings.transfer_holder,
              dueCents: due,
              reportedAt: transfer.reportedAt?.toISOString() ?? null,
              holdUntil: appointment.holdExpiresAt.toISOString(),
              automatic,
            }
          : null
      }
      whatsappUrl={whatsappLink(settings.whatsapp_phone, message)}
      group={group.map((g) => ({
        url: manageUrl(g.id),
        startsAt: g.startsAt.toISOString(),
        status: g.status,
        label: g.guestNumber === 0 ? "Titular" : `Acompañante ${g.guestNumber}`,
      }))}
      chargeArs={group.length ? group.reduce((sum, g) => sum + g.depositArs, 0) : appointment.depositArs}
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
