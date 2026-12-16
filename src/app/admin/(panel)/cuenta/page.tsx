import type { Metadata } from "next";
import { AdminSection } from "@/components/admin/admin-section";
import { PageHeader } from "@/components/admin/page-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireStaff } from "@/lib/auth/session";
import { AccountForms } from "@/modules/account/components/account-forms";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function CuentaPage() {
  return (
    <>
      <PageHeader
        title="Mi cuenta"
        description="Tu nombre, el mail con el que entrás, tu contraseña y el modo claro u oscuro."
        actions={<ThemeToggle />}
      />
      <AdminSection adminOnly={false}>
        <Account />
      </AdminSection>
    </>
  );
}

async function Account() {
  const { user } = await requireStaff();
  return <AccountForms name={user.name} email={user.email} />;
}
