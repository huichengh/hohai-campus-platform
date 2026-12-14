import {
  Armchair,
  BookOpen,
  Bus,
  BriefcaseBusiness,
  CalendarDays,
  ChefHat,
  Gift,
  GraduationCap,
  LayoutGrid,
  Map,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  armchair: Armchair,
  bus: Bus,
  map: Map,
  calendar: CalendarDays,
  graduation: GraduationCap,
  layout: LayoutGrid,
  briefcase: BriefcaseBusiness,
  store: Store,
  wrench: Wrench,
  sparkles: Sparkles,
  gift: Gift,
  chef: ChefHat,
  book: BookOpen,
  message: MessageCircle,
  shopping: ShoppingBag,
};

export function AppIcon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon size={size} className={className} />;
}
