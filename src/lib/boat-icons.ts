// Barche viste dall'alto per la mappa (stile «pianta nautica»): il disegno cambia con il tipo e con la lunghezza.
// Coordinate centrate sulla barca, prua verso la y negativa (come `boatPath`), in pixel della pianta.

import type { BoatType } from "./labels";

/** Un pezzo del disegno: riempito come lo scafo, come la coperta (bianco), col colore del contorno, o vuoto. */
export interface BoatPart {
  d: string;
  fill: "hull" | "deck" | "line" | "none";
  /** Spessore del tratto rispetto a quello dello scafo; 0 = senza tratto. */
  weight: number;
  round?: boolean;
}

export interface BoatIcon {
  /** Sagoma esterna: da lontano è l'unica cosa che si vede, piena nel colore dello stato. */
  hull: string;
  parts: BoatPart[];
}

/** Soglie (in metri) tra barca piccola, media e grande. */
export const SMALL_BOAT_M = 7;
export const LARGE_BOAT_M = 13;

const f = (v: number) => Math.round(v * 100) / 100;

function hullPath(length: number, beam: number, bowSharp = 0.42, sternW = 0.84, dx = 0): string {
  const l = length / 2;
  const h = beam / 2;
  const x = (v: number) => f(v + dx);
  return [
    `M ${x(-h * sternW)} ${f(l)}`,
    `L ${x(-h)} ${f(l * 0.15)}`,
    `C ${x(-h)} ${f(-l * bowSharp)} ${x(-h * 0.5)} ${f(-l * 0.86)} ${x(0)} ${f(-l)}`,
    `C ${x(h * 0.5)} ${f(-l * 0.86)} ${x(h)} ${f(-l * bowSharp)} ${x(h)} ${f(l * 0.15)}`,
    `L ${x(h * sternW)} ${f(l)}`,
    `Q ${x(0)} ${f(l * 1.03)} ${x(-h * sternW)} ${f(l)}`,
    "Z",
  ].join(" ");
}

/** Rettangolo con gli angoli arrotondati. */
function rect(x: number, y: number, w: number, h: number, r: number): string {
  const q = Math.min(r, w / 2, h / 2);
  return [
    `M ${f(x + q)} ${f(y)}`,
    `L ${f(x + w - q)} ${f(y)}`,
    `Q ${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + q)}`,
    `L ${f(x + w)} ${f(y + h - q)}`,
    `Q ${f(x + w)} ${f(y + h)} ${f(x + w - q)} ${f(y + h)}`,
    `L ${f(x + q)} ${f(y + h)}`,
    `Q ${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - q)}`,
    `L ${f(x)} ${f(y + q)}`,
    `Q ${f(x)} ${f(y)} ${f(x + q)} ${f(y)}`,
    "Z",
  ].join(" ");
}

function circle(cx: number, cy: number, r: number): string {
  return `M ${f(cx - r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 0 ${f(cx + r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 0 ${f(cx - r)} ${f(cy)} Z`;
}

function motor(lengthM: number, L: number, B: number): BoatIcon {
  const l = L / 2;
  const h = B / 2;
  const parts: BoatPart[] = [];
  if (lengthM < SMALL_BOAT_M) {
    // Barchino aperto: consolle, parabrezza e panca a poppa.
    parts.push({ d: rect(-B * 0.17, -l * 0.05, B * 0.34, L * 0.16, B * 0.06), fill: "deck", weight: 0.7 });
    parts.push({ d: `M ${f(-B * 0.2)} ${f(-l * 0.08)} Q 0 ${f(-l * 0.2)} ${f(B * 0.2)} ${f(-l * 0.08)}`, fill: "none", weight: 0.7 });
    parts.push({ d: rect(-h * 0.7, l * 0.62, B * 0.7, L * 0.07, B * 0.05), fill: "deck", weight: 0.6 });
  } else if (lengthM < LARGE_BOAT_M) {
    // Cabinato: tuga con parabrezza, pozzetto.
    parts.push({
      d: `M ${f(-h * 0.68)} ${f(-l * 0.05)} Q 0 ${f(-l * 0.42)} ${f(h * 0.68)} ${f(-l * 0.05)} L ${f(h * 0.68)} ${f(l * 0.32)} L ${f(-h * 0.68)} ${f(l * 0.32)} Z`,
      fill: "deck",
      weight: 0.7,
    });
    parts.push({ d: `M ${f(-h * 0.6)} ${f(-l * 0.08)} Q 0 ${f(-l * 0.36)} ${f(h * 0.6)} ${f(-l * 0.08)}`, fill: "none", weight: 1.6 });
    parts.push({ d: rect(-h * 0.62, l * 0.5, B * 0.62, L * 0.1, B * 0.06), fill: "none", weight: 0.6 });
  } else {
    // Yacht: sovrastruttura, flybridge, parabrezza e tender a poppa.
    parts.push({
      d: `M ${f(-h * 0.74)} ${f(-l * 0.2)} Q 0 ${f(-l * 0.55)} ${f(h * 0.74)} ${f(-l * 0.2)} L ${f(h * 0.74)} ${f(l * 0.45)} L ${f(-h * 0.74)} ${f(l * 0.45)} Z`,
      fill: "deck",
      weight: 0.7,
    });
    parts.push({ d: rect(-h * 0.5, -l * 0.12, B * 0.5, L * 0.32, B * 0.1), fill: "hull", weight: 0.7 });
    parts.push({ d: `M ${f(-h * 0.66)} ${f(-l * 0.22)} Q 0 ${f(-l * 0.48)} ${f(h * 0.66)} ${f(-l * 0.22)}`, fill: "none", weight: 1.8 });
    parts.push({ d: rect(-h * 0.32, l * 0.58, B * 0.32, L * 0.12, B * 0.16), fill: "deck", weight: 0.6 });
  }
  return { hull: hullPath(L, B), parts };
}

function sail(lengthM: number, L: number, B: number): BoatIcon {
  const l = L / 2;
  const h = B / 2;
  const cabin = lengthM >= SMALL_BOAT_M;
  const parts: BoatPart[] = [];
  if (cabin) {
    parts.push({
      d: `M ${f(-h * 0.52)} ${f(-l * 0.2)} Q 0 ${f(-l * 0.42)} ${f(h * 0.52)} ${f(-l * 0.2)} L ${f(h * 0.55)} ${f(l * 0.18)} L ${f(-h * 0.55)} ${f(l * 0.18)} Z`,
      fill: "deck",
      weight: 0.7,
    });
  }
  // Pozzetto.
  parts.push({ d: rect(-h * 0.6, l * (cabin ? 0.26 : 0.05), B * 0.6, L * (cabin ? 0.28 : 0.4), B * 0.08), fill: "none", weight: 0.6 });
  // Albero con il boma: il segno della barca a vela.
  const mastY = -l * 0.25;
  parts.push({ d: `M 0 ${f(mastY)} L 0 ${f(l * (cabin ? 0.45 : 0.55))}`, fill: "none", weight: 1.4, round: true });
  parts.push({ d: circle(0, mastY, B * 0.07), fill: "line", weight: 0 });
  if (lengthM >= 12) {
    // Due ruote del timone.
    parts.push({ d: circle(-h * 0.35, l * 0.62, B * 0.09), fill: "none", weight: 0.6 });
    parts.push({ d: circle(h * 0.35, l * 0.62, B * 0.09), fill: "none", weight: 0.6 });
  }
  return { hull: hullPath(L, B, 0.3, 0.9), parts };
}

function rib(lengthM: number, L: number, B: number): BoatIcon {
  const l = L / 2;
  const h = B / 2;
  const t = B * 0.2;
  // Tubolari a U, prua tonda, poppa aperta.
  const hull = `M ${f(-h)} ${f(l)} L ${f(-h)} ${f(-l * 0.35)} Q ${f(-h)} ${f(-l)} 0 ${f(-l)} Q ${f(h)} ${f(-l)} ${f(h)} ${f(-l * 0.35)} L ${f(h)} ${f(l)} Z`;
  const parts: BoatPart[] = [
    {
      d: `M ${f(-h + t)} ${f(l * 0.92)} L ${f(-h + t)} ${f(-l * 0.3)} Q ${f(-h + t)} ${f(-l + t * 1.4)} 0 ${f(-l + t * 1.4)} Q ${f(h - t)} ${f(-l + t * 1.4)} ${f(h - t)} ${f(-l * 0.3)} L ${f(h - t)} ${f(l * 0.92)} Z`,
      fill: "deck",
      weight: 0.6,
    },
    { d: rect(-B * 0.16, -l * 0.05, B * 0.32, L * 0.18, B * 0.06), fill: "hull", weight: 0.6 },
  ];
  if (lengthM >= 6) parts.push({ d: rect(-B * 0.22, l * 0.32, B * 0.44, L * 0.12, B * 0.06), fill: "hull", weight: 0.6 });
  // Fuoribordo.
  parts.push({ d: rect(-B * 0.12, l * 0.93, B * 0.24, L * 0.06, B * 0.03), fill: "line", weight: 0 });
  return { hull, parts };
}

function catamaran(L: number, B: number): BoatIcon {
  const l = L / 2;
  const h = B / 2;
  const hw = B * 0.26;
  const hull = `${hullPath(L, hw, 0.2, 0.95, -h + hw / 2)} ${hullPath(L, hw, 0.2, 0.95, h - hw / 2)}`;
  return {
    hull,
    parts: [
      { d: rect(-h + hw * 0.6, -l * 0.15, B - hw * 1.2, L * 0.55, B * 0.05), fill: "deck", weight: 0.8 },
      // Rete di prua tra i due scafi.
      { d: `M ${f(-h + hw * 0.6)} ${f(-l * 0.15)} L 0 ${f(-l * 0.6)} L ${f(h - hw * 0.6)} ${f(-l * 0.15)}`, fill: "none", weight: 0.5 },
      { d: circle(0, -l * 0.12, B * 0.04), fill: "line", weight: 0 },
    ],
  };
}

/**
 * Disegno della barca alla misura data (lunghezza e larghezza in pixel della pianta); `lengthM` è la lunghezza vera e sceglie
 * il disegno (piccola, media, grande). «Altro» si disegna come una barca a motore.
 */
export function boatIcon(type: BoatType, lengthM: number, length: number, beam: number): BoatIcon {
  switch (type) {
    case "vela":
      return sail(lengthM, length, beam);
    case "gommone":
      return rib(lengthM, length, beam);
    case "catamarano":
      return catamaran(length, beam);
    default:
      return motor(lengthM, length, beam);
  }
}
