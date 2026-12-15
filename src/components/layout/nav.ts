import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  FolderTree,
  HandCoins,
  LayoutDashboard,
  PiggyBank,
  Repeat,
  Settings,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Aparece en la barra inferior móvil (el resto va en "Más"). */
  primary?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Resumen", icon: LayoutDashboard, primary: true },
  { href: "/transacciones", label: "Transacciones", icon: ArrowLeftRight, primary: true },
  { href: "/cuentas", label: "Cuentas", icon: Wallet, primary: true },
  { href: "/presupuestos", label: "Presupuestos", icon: PiggyBank, primary: true },
  { href: "/categorias", label: "Categorías", icon: FolderTree },
  { href: "/metas", label: "Metas", icon: Target },
  { href: "/recurrentes", label: "Recurrentes", icon: Repeat },
  { href: "/deudas", label: "Deudas", icon: HandCoins },
  { href: "/planificador", label: "Planificador", icon: CalendarDays },
  { href: "/reportes", label: "Reportes", icon: BarChart3 },
  { href: "/configuracion", label: "Configuración", icon: Settings },
];
