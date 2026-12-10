// «Allinea in fila» nell'editor della Mappa del porto: rimette dritti i posti scelti, dove sono.
import { compareCodes } from "./berth-codes";
import { normalizeAngle, rowAxis, type Placement, type Point } from "./plan";

export interface AlignBerth {
  id: string;
  code: string;
  x: number;
  y: number;
  /** Gradi; a 0° il lato lungo è verticale. */
  angle: number;
  lengthCm: number;
  beamCm: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Estremità dei posti di misure diverse: «prua» = allineati sul lato verso l'acqua (lontano dal pontile), «pontile» = sul lato del
 * pontile, «centro» = centri in linea (le estremità sporgono da tutte e due le parti).
 */
export type AlignEnds = "prua" | "pontile" | "centro";

/**
 * Posti scelti rimessi in fila: direzione dall'orientamento medio dei posti (all'inglese, se stanno uno dietro l'altro, lungo il
 * loro lato lungo), verso dal primo all'ultimo codice; le file (una, o
 * due una di fronte all'altra) si riconoscono dalla distanza di traverso. Ogni fila diventa dritta, in ordine di codice, a passo
 * stretto (i posti si toccano, ognuno largo quanto è), tutte dalla stessa radice e con i posti allo stesso angolo.
 */
export function alignRows(
  berths: AlignBerth[],
  pxPerMeter: number,
  ends: AlignEnds = "centro",
  /** Linea del pontile (tracciata o ricavata dai posti): dice da che parte di ogni fila sta il pontile. */
  pierLine: { a: Point; b: Point } | null = null,
): Placement[] {
  if (berths.length < 2 || pxPerMeter <= 0) return [];
  const axis = rowAxis(berths, pxPerMeter);
  const alongside = axis.mooring === "inglese";
  let d = axis.d;
  const byCode = [...berths].sort((p, q) => compareCodes(p.code, q.code));
  const first = byCode[0];
  const last = byCode[byCode.length - 1];
  if ((last.x - first.x) * d.x + (last.y - first.y) * d.y < 0)
    d = { x: -d.x, y: -d.y };
  const left = { x: d.y, y: -d.x };
  const origin = { x: first.x, y: first.y };
  const along = (b: AlignBerth) =>
    (b.x - origin.x) * d.x + (b.y - origin.y) * d.y;
  const across = (b: AlignBerth) =>
    (b.x - origin.x) * left.x + (b.y - origin.y) * left.y;

  // File: si separano dove, di traverso, c'è uno stacco di più di mezzo posto (all'inglese, di mezza larghezza).
  const lengthPx =
    (median(berths.map((b) => (alongside ? b.beamCm : b.lengthCm))) / 100) *
    pxPerMeter;
  const sorted = [...berths].sort((p, q) => across(p) - across(q));
  const rows: AlignBerth[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    if (across(sorted[i]) - across(sorted[i - 1]) > 0.5 * lengthPx)
      rows.push([]);
    rows[rows.length - 1].push(sorted[i]);
  }

  // Lungo la fila i posti si toccano: ognuno occupa la sua larghezza (all'inglese la sua lunghezza), senza spazi in mezzo.
  const widthPx = (b: AlignBerth) =>
    ((alongside ? b.lengthCm : b.beamCm) / 100) * pxPerMeter;
  const start = Math.min(...berths.map(along));
  const lineAngle = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  const angle = normalizeAngle(alongside ? lineAngle + 90 : lineAngle);

  // Metà ingombro di traverso di un posto (di prua metà lunghezza, all'inglese metà larghezza).
  const half = (b: AlignBerth) =>
    ((alongside ? b.beamCm : b.lengthCm) / 200) * pxPerMeter;
  const offsets = rows.map((row) => median(row.map(across)));
  const lineAcross = pierLine
    ? ((pierLine.a.x - origin.x) * left.x +
        (pierLine.a.y - origin.y) * left.y +
        ((pierLine.b.x - origin.x) * left.x +
          (pierLine.b.y - origin.y) * left.y)) /
      2
    : null;
  // Da che parte (+1 = verso «left», -1 = al contrario) sta il pontile per ogni fila: la linea del pontile o, senza, l'altra fila.
  const pierSide = (i: number): number => {
    if (lineAcross !== null && Math.abs(lineAcross - offsets[i]) > 1e-6)
      return Math.sign(lineAcross - offsets[i]);
    const others = offsets.filter((_, j) => j !== i);
    if (others.length === 0) return 0;
    return Math.sign(
      others.reduce((sum, o) => sum + o, 0) / others.length - offsets[i],
    );
  };

  return rows.flatMap((row, i) => {
    const s =
      ends === "centro" ? 0 : pierSide(i) * (ends === "pontile" ? 1 : -1);
    // Lato da allineare: dove le estremità stanno ora in mediana; ogni posto vi appoggia la sua estremità.
    const edge = median(row.map((b) => across(b) + s * half(b)));
    const ordered = [...row].sort((p, q) => compareCodes(p.code, q.code));
    let t = start;
    return ordered.map((b, k) => {
      if (k > 0) t += (widthPx(ordered[k - 1]) + widthPx(b)) / 2;
      const offset = s === 0 ? offsets[i] : edge - s * half(b);
      return {
        id: b.id,
        x: round1(origin.x + d.x * t + left.x * offset),
        y: round1(origin.y + d.y * t + left.y * offset),
        angle,
      };
    });
  });
}

/**
 * «Lunghezza ±»: allunga o accorcia di `meters` i posti scelti lungo la loro fila, dal centro, lasciandoli in fila. Le file (una, o due
 * una di fronte all'altra) si riconoscono come in `alignRows`; ogni posto resta nella sua fila (rimessa dritta, alla distanza di
 * traverso tipica della fila) e nel suo ordine, con il suo angolo. Accorciando ci si ferma quando a ogni posto resta la parte
 * `minShare` del suo spazio (1 = si toccano; all'inglese conta la lunghezza, di prua la larghezza). `scale` è il fattore applicato lungo la fila.
 */
/** Posti barca: accorciando la fila ognuno può scendere fino al 40% della sua larghezza massima (la banchina vera è più corta). */
export const BERTH_MIN_SHARE = 0.4;

export function stretchRows(
  berths: AlignBerth[],
  pxPerMeter: number,
  meters: number,
  /**
   * Quanto di ogni posto deve restare accorciando: 1 = mai sovrapposti (posti auto). I posti barca usano `BERTH_MIN_SHARE`: la
   * banchina vera può essere più corta della somma delle larghezze massime e sulla mappa i posti si stringono (`fitBerths`).
   */
  minShare = 1,
): {
  placements: Placement[];
  scale: number;
  mid: number;
  d: { x: number; y: number };
} | null {
  if (berths.length < 2 || pxPerMeter <= 0) return null;
  const axis = rowAxis(berths, pxPerMeter);
  const alongside = axis.mooring === "inglese";
  const d = axis.d;
  const n = { x: -d.y, y: d.x };
  const along = (b: AlignBerth) => b.x * d.x + b.y * d.y;
  const across = (b: AlignBerth) => b.x * n.x + b.y * n.y;
  const ts = berths.map(along);
  const lo = Math.min(...ts);
  const hi = Math.max(...ts);
  const len = hi - lo;
  if (len < 1) return null;
  const scale = Math.max(0.05, (len + meters * pxPerMeter) / len);
  const mid = (lo + hi) / 2;

  // File: si separano dove, di traverso, c'è uno stacco di più di mezzo posto (all'inglese, di mezza larghezza).
  const depth =
    (median(berths.map((b) => (alongside ? b.beamCm : b.lengthCm))) / 100) *
    pxPerMeter;
  const sorted = [...berths].sort((p, q) => across(p) - across(q));
  const rows: AlignBerth[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    if (across(sorted[i]) - across(sorted[i - 1]) > 0.5 * depth) rows.push([]);
    rows[rows.length - 1].push(sorted[i]);
  }

  const placements: Placement[] = [];
  for (const row of rows) {
    const offset = median(row.map(across));
    const items = [...row].sort(
      (p, q) => along(p) - along(q) || compareCodes(p.code, q.code),
    );
    const t = items.map((b) => mid + (along(b) - mid) * scale);
    // Spazio minimo tra due posti vicini: mezzo posto ciascuno (più un filo), o la parte `minShare` dei posti.
    const span = (b: AlignBerth) =>
      ((alongside ? b.lengthCm : b.beamCm) / 200) * pxPerMeter;
    const gap = (i: number) => (span(items[i]) + span(items[i + 1])) * (minShare >= 1 ? 1.02 : minShare);
    // Dal posto più vicino al centro verso le due estremità.
    let c = 0;
    for (let i = 1; i < t.length; i++)
      if (Math.abs(t[i] - mid) < Math.abs(t[c] - mid)) c = i;
    for (let i = c + 1; i < t.length; i++)
      t[i] = Math.max(t[i], t[i - 1] + gap(i - 1));
    for (let i = c - 1; i >= 0; i--) t[i] = Math.min(t[i], t[i + 1] - gap(i));
    items.forEach((b, i) => {
      placements.push({
        id: b.id,
        x: round1(d.x * t[i] + n.x * offset),
        y: round1(d.y * t[i] + n.y * offset),
        angle: normalizeAngle(b.angle),
      });
    });
  }
  return { placements, scale, mid, d };
}
