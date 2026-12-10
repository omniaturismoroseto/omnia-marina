import { createElement } from "react";
import {
  AccessibilityLine,
  AnchorLine,
  BanknoteLine,
  Building2Line,
  BusLine,
  CarTaxiFrontLine,
  CoffeeLine,
  ConstructionLine,
  DropletsLine,
  ForkliftLine,
  FuelLine,
  HotelLine,
  InfoLine,
  PlugLine,
  RunnerLine,
  SailboatLine,
  ShoppingCartLine,
  ShowerHeadLine,
  SquareParkingLine,
  StoreLine,
  ToiletLine,
  Trash2Line,
  UtensilsCrossedLine,
  WashingMachineLine,
  WifiLine,
  type AppIcon,
} from "@/components/icons";
import {
  BoatTrailerGlyph,
  CrossedAnchorsGlyph,
  DefibrillatorGlyph,
  FirstAidGlyph,
  PharmacyGlyph,
  SlipwayGlyph,
  TennisBallGlyph,
  TravelLiftGlyph,
} from "@/components/service-glyphs";
import type { PortServiceKey } from "@/lib/port-services";

const ICONS: Record<PortServiceKey, AppIcon> = {
  carburante: FuelLine,
  bar: CoffeeLine,
  ristorante: UtensilsCrossedLine,
  parcheggio: SquareParkingLine,
  cantiere: TravelLiftGlyph,
  officina: ConstructionLine,
  porto_secco: BoatTrailerGlyph,
  gru: ForkliftLine,
  scivolo: SlipwayGlyph,
  servizi: ToiletLine,
  docce: ShowerHeadLine,
  lavanderia: WashingMachineLine,
  ufficio: Building2Line,
  ormeggiatori: AnchorLine,
  market: ShoppingCartLine,
  nautica: StoreLine,
  rifiuti: Trash2Line,
  acqua: DropletsLine,
  elettricita: PlugLine,
  soccorso: FirstAidGlyph,
  defibrillatore: DefibrillatorGlyph,
  capitaneria: CrossedAnchorsGlyph,
  informazioni: InfoLine,
  noleggio: SailboatLine,
  hotel: HotelLine,
  farmacia: PharmacyGlyph,
  bancomat: BanknoteLine,
  bus: BusLine,
  taxi: CarTaxiFrontLine,
  wifi: WifiLine,
  accessibile: AccessibilityLine,
  tennis: TennisBallGlyph,
  sport: RunnerLine,
};

export function serviceIcon(key: string): AppIcon {
  return ICONS[key as PortServiceKey] ?? InfoLine;
}

// createElement: l'icona cambia con il tipo di servizio, ma è sempre uno dei componenti fissi di ICONS.
export function ServiceIcon({ service, size = 16, className }: { service: string; size?: number; className?: string }) {
  return createElement(serviceIcon(service), { size, className, "aria-hidden": true });
}

// Stile della pianta nautica: cerchio bianco con un anello grigio esterno e uno blu interno, simbolo a linea blu.
const RING = "#b9c4d0";
const NAVY = "#24497a";

/** Il servizio nella legenda e negli elenchi: lo stesso segnaposto della mappa, in piccolo. */
export function ServiceBadge({ service, size = 24 }: { service: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" className="shrink-0" aria-hidden="true">
      <ServiceMarker service={service} x={0} y={0} r={10.5} fixed />
    </svg>
  );
}

/** Raggio dei segnaposto dei servizi sullo schermo, in pixel: al massimo 12 (si vedono bene anche sul telefono), almeno 7. */
const MARKER_SCREEN_RADIUS = 12;
const MARKER_MIN_RADIUS = 7;

/**
 * Segnaposto di un servizio dentro un SVG, centrato in (x, y), raggio r: cerchio bianco, anello grigio fuori e blu dentro, simbolo a
 * linea blu. Scelto: anello esterno arancio.
 */
export function ServiceMarker({
  service,
  x,
  y,
  r,
  selected = false,
  fixed = false,
}: {
  service: string;
  x: number;
  y: number;
  r: number;
  selected?: boolean;
  /** Misura fissa (legenda): niente adattamento all'ingrandimento della mappa. */
  fixed?: boolean;
}) {
  const s = r * 1.3;
  // --plan-px lo imposta PlanZoom (pixel dello schermo per pixel della pianta). Il segnaposto segue l'ingrandimento come la pianta
  // (raggio r) ma sullo schermo resta tra MARKER_MIN_RADIUS e MARKER_SCREEN_RADIUS: con la mappa intera e piccola (telefono) non
  // copre i posti, ingrandendo non diventa enorme. Fuori da PlanZoom resta com'è disegnato.
  const natural = `(${r} * var(--plan-px, ${MARKER_SCREEN_RADIUS / r}))`;
  const k = `calc(clamp(${MARKER_MIN_RADIUS}, ${natural}, ${MARKER_SCREEN_RADIUS}) / ${natural})`;
  return (
    <g style={fixed ? undefined : { transform: `scale(${k})`, transformBox: "fill-box", transformOrigin: "center" }}>
      <circle cx={x} cy={y} r={r} fill="#ffffff" stroke={selected ? "#d4502a" : RING} strokeWidth={r * (selected ? 0.24 : 0.18)} />
      <circle cx={x} cy={y} r={r * 0.78} fill="none" stroke={NAVY} strokeWidth={r * 0.11} />
      {createElement(serviceIcon(service), { x: x - s / 2, y: y - s / 2, width: s, height: s, color: NAVY, "aria-hidden": true })}
    </g>
  );
}
