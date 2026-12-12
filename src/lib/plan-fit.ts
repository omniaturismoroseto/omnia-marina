// Posti adattati alla banchina sulla mappa. La larghezza massima di un posto (tariffe, categorie, «barca troppo larga») non cambia:
// cambia solo quanto spazio prende il posto nel disegno. Lungo ogni fila lo spazio è quello che i posti occupano sulla pianta (la
// banchina vera, anche più corta della somma delle larghezze massime): i posti con una barca assegnata prendono la larghezza della
// barca più il margine dei parabordi, i liberi si dividono il resto (al massimo fino alla loro larghezza massima). Ordine e numeri
// dei posti non cambiano. All'inglese conta la lunghezza invece della larghezza.

import { isAlongside, type Point } from "./plan";

export interface FitBerth {
  id: string;
  x: number;
  y: number;
  /** Gradi; a 0° il lato lungo è verticale. */
  angle: number;
  lengthCm: number;
  beamCm: number;
  /** Barca assegnata (contratto nel giorno mostrato): le sue misure; null = posto libero. */
  boat: { lengthCm: number; beamCm: number } | null;
}

export interface FitPlace {
  x: number;
  y: number;
  /** Spazio del posto lungo la fila, in pixel della pianta (di prua è la larghezza, all'inglese la lunghezza). */
  alongPx: number;
  /** All'inglese: lo spazio lungo la fila è la lunghezza del posto. */
  alongside: boolean;
}

export interface FitResult {
  places: Map<string, FitPlace>;
  /** Banchine e pontili dove le barche assegnate non ci stanno. */
  fullUnits: Set<string>;
  /** I posti di quelle banchine e quei pontili. */
  fullBerths: Set<string>;
}

/** Margine accanto a ogni barca per i parabordi: 5 cm per lato. */
export const FENDER_MARGIN_CM = 10;
/** Sotto questo spazio un posto libero non si stringe (quando le barche non ci stanno). */
const MIN_FREE_M = 1;

const dot = (p: Point, q: Point) => p.x * q.x + p.y * q.y;
const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Dove disegnare i posti di ogni banchina o pontile (`units`: direzione lungo il pontile e posti, da `buildDrawing`).
 * Ogni fila (i due lati di un pontile sono file diverse) si divide dove c'è un vuoto molto più grande del passo tra i posti: ogni
 * tratto continuo tiene la sua lunghezza (dal primo all'ultimo posto, più mezzo passo per parte) e i posti vi si ridistribuiscono.
 * Con `widthOnly` i posti restano dove sono e si stringono, in proporzione alla loro larghezza, solo dove non ci stanno (editor).
 */
export function fitBerths(
  units: { id: string; d: Point; berthIds: string[] }[],
  berths: FitBerth[],
  pxPerMeter: number,
  options: { marginCm?: number; widthOnly?: boolean } = {},
): FitResult {
  const m = pxPerMeter;
  const margin = options.marginCm ?? FENDER_MARGIN_CM;
  const byId = new Map(berths.map((b) => [b.id, b]));
  const places = new Map<string, FitPlace>();
  const fullUnits = new Set<string>();
  const fullBerths = new Set<string>();
  if (m <= 0) return { places, fullUnits, fullBerths };

  for (const unit of units) {
    const list = unit.berthIds.flatMap((id) => byId.get(id) ?? []);
    if (list.length === 0) continue;
    const d = unit.d;
    const n = { x: -d.y, y: d.x };
    const alongside = (b: FitBerth) => isAlongside(b.angle, d);
    const nominal = (b: FitBerth) => ((alongside(b) ? b.lengthCm : b.beamCm) / 100) * m;
    const depth = (b: FitBerth) => ((alongside(b) ? b.beamCm : b.lengthCm) / 100) * m;
    const boatAlong = (b: FitBerth) => (b.boat ? (((alongside(b) ? b.boat.lengthCm : b.boat.beamCm) + margin) / 100) * m : null);

    // File: si separano dove, di traverso, c'è uno stacco di più di mezzo posto.
    const sortedAcross = [...list].sort((p, q) => dot(p, n) - dot(q, n));
    const rows: FitBerth[][] = [[sortedAcross[0]]];
    for (let i = 1; i < sortedAcross.length; i++) {
      const prev = sortedAcross[i - 1];
      const cur = sortedAcross[i];
      if (dot(cur, n) - dot(prev, n) > 0.5 * Math.min(depth(prev), depth(cur))) rows.push([]);
      rows[rows.length - 1].push(cur);
    }

    let full = false;
    for (const row of rows) {
      const items = [...row].sort((p, q) => dot(p, d) - dot(q, d));
      const t = items.map((b) => dot(b, d));
      // Tratti continui: un vuoto più grande di una volta e mezza il passo tipico (e dei posti vicini) li separa.
      const steps = t.slice(1).map((v, i) => v - t[i]);
      const typical = steps.length > 0 ? median(steps) : 0;
      const segments: number[][] = [[0]];
      for (let i = 1; i < items.length; i++) {
        const gap = t[i] - t[i - 1];
        const wide = 1.2 * Math.max(nominal(items[i - 1]), nominal(items[i]));
        if (gap > 1.5 * typical && gap > wide) segments.push([]);
        segments[segments.length - 1].push(i);
      }

      for (const seg of segments) {
        const k = seg.length;
        const step = k > 1 ? (t[seg[k - 1]] - t[seg[0]]) / (k - 1) : nominal(items[seg[0]]);
        const room = k * step;
        const start = t[seg[0]] - step / 2;

        if (options.widthOnly) {
          // Ogni posto alla sua larghezza; se con un vicino non ci sta, entrambi si stringono nella stessa proporzione (mai un
          // passo medio uguale per tutti: un posto più largo degli altri resterebbe stretto in mezzo a due vuoti).
          const share = (a: number, b: number) => {
            const need = (nominal(items[a]) + nominal(items[b])) / 2;
            return need > 0 ? (t[b] - t[a]) / need : 1;
          };
          seg.forEach((i, j) => {
            const b = items[i];
            let s = 1;
            if (j > 0) s = Math.min(s, share(seg[j - 1], i));
            if (j < k - 1) s = Math.min(s, share(i, seg[j + 1]));
            places.set(b.id, { x: b.x, y: b.y, alongPx: nominal(b) * Math.max(0, s), alongside: alongside(b) });
          });
          continue;
        }

        // Una barca sola in un tratto di un posto: il posto si allarga quanto serve alla barca.
        const occupied = seg.map((i) => boatAlong(items[i]));
        const taken = occupied.reduce<number>((sum, v) => sum + (v ?? 0), 0);
        const freeCount = occupied.filter((v) => v === null).length;
        const widths: number[] = [];
        if (taken > room + 0.01 * m && k > 1) {
          // Le barche non ci stanno: si stringe tutto in proporzione e la banchina si segnala.
          full = true;
          const scale = room / (taken + freeCount * MIN_FREE_M * m);
          for (const v of occupied) widths.push((v ?? MIN_FREE_M * m) * scale);
        } else {
          const share = freeCount > 0 ? Math.max(0, room - taken) / freeCount : 0;
          seg.forEach((i, j) => widths.push(occupied[j] ?? Math.min(nominal(items[i]), share)));
        }
        if (k === 1) {
          const b = items[seg[0]];
          places.set(b.id, { x: b.x, y: b.y, alongPx: widths[0], alongside: alongside(b) });
          continue;
        }
        // Lo spazio avanzato si divide in parti uguali tra i posti: il tratto resta lungo quanto prima.
        const slack = Math.max(0, room - widths.reduce((s, w) => s + w, 0)) / k;
        let at = start + slack / 2;
        seg.forEach((i, j) => {
          const b = items[i];
          const center = at + widths[j] / 2;
          at += widths[j] + slack;
          const shift = center - t[i];
          places.set(b.id, { x: b.x + d.x * shift, y: b.y + d.y * shift, alongPx: widths[j], alongside: alongside(b) });
        });
      }
    }
    if (full) {
      fullUnits.add(unit.id);
      for (const b of list) fullBerths.add(b.id);
    }
  }
  return { places, fullUnits, fullBerths };
}
