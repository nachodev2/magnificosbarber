import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { getSettings } from "@/lib/settings";
import { SettingsForm } from "@/modules/catalog/components/settings-form";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" description="Minutos de bloqueo para pagar la seña, anticipación mínima y datos del negocio." />
      <AdminSection>
        <Settings />
      </AdminSection>
    </>
  );
}

async function Settings() {
  return <SettingsForm settings={await getSettings()} />;
}
