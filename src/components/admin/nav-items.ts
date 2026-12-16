import {
  CalendarDays,
  ChartNoAxesColumn,
  Clock,
  Scissors,
  Settings,
  ShoppingBag,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type AdminNavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean };

/**
 * Secciones del panel. Para agregar una, sumala acá y creá su carpeta en
 * src/app/admin/(panel)/<seccion>. `adminOnly` la oculta a los barberos.
 */
export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin", label: "Agenda", icon: CalendarDays },
  { href: "/admin/clientes", label: "Clientes", icon: UsersRound },
  { href: "/admin/servicios", label: "Servicios", icon: Scissors, adminOnly: true },
  { href: "/admin/horarios", label: "Horarios", icon: Clock, adminOnly: true },
  { href: "/admin/barberos", label: "Barberos", icon: UserRound, adminOnly: true },
  { href: "/admin/tienda", label: "Tienda", icon: ShoppingBag, adminOnly: true },
  { href: "/admin/estadisticas", label: "Estadísticas", icon: ChartNoAxesColumn, adminOnly: true },
  { href: "/admin/ajustes", label: "Ajustes", icon: Settings, adminOnly: true },
];
