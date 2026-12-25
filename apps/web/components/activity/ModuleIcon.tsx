import { createElement } from 'react';
import {
  Bike,
  Bus,
  CableCar,
  Car,
  CarTaxiFront,
  Flag,
  Footprints,
  Plane,
  Sailboat,
  ShieldCheck,
  Ship,
  Sparkles,
  Ticket,
  TrainFront,
  TrainFrontTunnel,
  TramFront,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type { ModuleType, TransportMode } from '@trip-organizer/shared';

const moduleIcons: Record<ModuleType, LucideIcon> = {
  gathering: Flag,
  transport: Bus,
  meal: UtensilsCrossed,
  ticketed: Ticket,
  free_time: Footprints,
  briefing: ShieldCheck,
  custom: Sparkles,
};

const transportIcons: Record<TransportMode, LucideIcon> = {
  bus: Bus,
  coach: Bus,
  train: TrainFront,
  tram: TramFront,
  metro: TrainFrontTunnel,
  ferry: Ship,
  boat: Sailboat,
  flight: Plane,
  car: Car,
  taxi: CarTaxiFront,
  bike: Bike,
  walk: Footprints,
  cableCar: CableCar,
  other: Bus,
};

export function moduleIcon(type: ModuleType, config?: Record<string, unknown>): LucideIcon {
  if (type === 'transport' && config?.mode)
    return transportIcons[config.mode as TransportMode] ?? Bus;
  return moduleIcons[type];
}

/** The module's icon. Decorative: the module's name is always shown next to it. */
export function ModuleIcon({
  type,
  config,
  className,
}: {
  type: ModuleType;
  config?: Record<string, unknown>;
  className?: string;
}) {
  return createElement(moduleIcon(type, config), {
    'aria-hidden': true,
    className,
    strokeWidth: 1.75,
  });
}
