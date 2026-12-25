import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { SettingsForm } from "@/modules/catalog/components/settings-form";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" description="Reservas, beneficio de la tarjeta, cómo cobrás, WhatsApp y datos del negocio." />
      <AdminSection>
        <Settings />
      </AdminSection>
    </>
  );
}

async function Settings() {
  const { whatsapp_token_enc: token, ...settings } = await getSettings();
  return <SettingsForm settings={settings} mpConnected={Boolean(env.MP_ACCESS_TOKEN)} whatsappTokenSaved={token !== ""} />;
}
