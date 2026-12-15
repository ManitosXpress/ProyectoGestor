import {
  Baby, Banknote, Bike, BookOpen, Briefcase, Building2, Bus, Car, Clapperboard, Coffee, Coins, CreditCard,
  Dumbbell, Ellipsis, Fuel, Gamepad2, Gift, Globe, GraduationCap, HeartPulse, House, Landmark, Laptop, Music,
  PawPrint, Pill, PiggyBank, Plane, CirclePlus, Receipt, Repeat, Shield, Shirt, ShoppingBag, Smartphone,
  Sparkles, Stethoscope, Store, Tag, Target, TrendingUp, Undo2, Users, Utensils, Wallet, Wifi, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";

/** Los nombres coinciden con los usados en las categorías/cuentas por defecto de la base de datos. */
export const ICONS: Record<string, LucideIcon> = {
  wallet: Wallet, banknote: Banknote, "credit-card": CreditCard, "piggy-bank": PiggyBank, landmark: Landmark,
  "trending-up": TrendingUp, coins: Coins, "building-2": Building2,
  utensils: Utensils, coffee: Coffee, home: House, car: Car, bus: Bus, fuel: Fuel, bike: Bike, plane: Plane,
  "heart-pulse": HeartPulse, pill: Pill, stethoscope: Stethoscope, dumbbell: Dumbbell,
  "graduation-cap": GraduationCap, "book-open": BookOpen, clapperboard: Clapperboard, music: Music,
  "gamepad-2": Gamepad2, "shopping-bag": ShoppingBag, shirt: Shirt, smartphone: Smartphone, laptop: Laptop,
  repeat: Repeat, users: Users, baby: Baby, "paw-print": PawPrint, sparkles: Sparkles, receipt: Receipt,
  gift: Gift, briefcase: Briefcase, store: Store, "undo-2": Undo2, "plus-circle": CirclePlus,
  wifi: Wifi, zap: Zap, wrench: Wrench, globe: Globe, shield: Shield, target: Target, tag: Tag, ellipsis: Ellipsis,
};

export const ICON_NAMES = Object.keys(ICONS);

export function getIcon(name: string): LucideIcon {
  return ICONS[name] ?? Tag;
}

export const COLOR_PALETTE = [
  "#ef4444", "#f97316", "#f59e0b", "#84cc16", "#10b981", "#14b8a6", "#06b6d4",
  "#3b82f6", "#6366f1", "#8b5cf6", "#d946ef", "#ec4899", "#64748b",
] as const;
