// «Allinea in fila» e «Allinea prua / centro / poppa» nell'editor della Mappa del porto: rimettono in ordine i posti scelti, dove sono.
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
  /** Verso della prua (la freccia bianca dell'editor): +1 = y positiva del posto. Serve a «Allinea in fila» per le file e le estremità. */
  bow?: 1 | -1;
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Estremità dei posti da mettere in linea con «Allinea prua / centro / poppa»: prua = dove punta la freccia del posto. */
export type AlignEnds = "prua" | "centro" | "poppa";

/** Direzione della prua di un posto sulla pianta: il suo asse lungo, verso la freccia (`bow` +1 = y positiva del posto). */
export function bowVector(angle: number, bow: 1 | -1): Point {
  const r = (angle * Math.PI) / 180;
  return { x: -bow * Math.sin(r), y: bow * Math.cos(r) };
}

/**
 * Posti scelti rimessi in fila: direzione dall'orientamento medio dei posti (all'inglese, se stanno uno dietro l'altro, lungo il
 * loro lato lungo), verso dal primo all'ultimo codice. Ogni fila diventa dritta, in ordine di codice, a passo stretto (i posti si
 * toccano, ognuno largo quanto è), tutte dalla stessa radice e con i posti allo stesso angolo.
 * Le file: con la freccia della prua (`bow`) i posti che guardano dalla stessa parte stanno nella stessa fila (i due lati di un
 * pontile guardano da parti opposte) e si separano solo se le loro poppe sono lontane; senza freccia si guarda il centro.
 * Le estremità non cambiano allineamento: ogni fila resta allineata su prua, centro o poppa, quello dei tre che è già più in linea
 * (per cambiarlo c'è `alignBerthEnds`). Così rifare «Allinea in fila» non sposta più niente.
 */
export function alignRows(berths: AlignBerth[], pxPerMeter: number): Placement[] {
  if (berths.length < 2 || pxPerMeter <= 0) return [];
  const axis = rowAxis(berths, pxPerMeter);
  const alongside = axis.mooring === "inglese";
  let d = axis.d;
  const byCode = [...berths].sort((p, q) => compareCodes(p.code, q.code));
  const first = byCode[0];
  const last = byCode[byCode.length - 1];
  if ((last.x - first.x) * d.x + (last.y - first.y) * d.y < 0) d = { x: -d.x, y: -d.y };
  const left = { x: d.y, y: -d.x };
  const origin = { x: first.x, y: first.y };
  const along = (b: AlignBerth) => (b.x - origin.x) * d.x + (b.y - origin.y) * d.y;
  const across = (b: AlignBerth) => (b.x - origin.x) * left.x + (b.y - origin.y) * left.y;
  // Metà ingombro di traverso di un posto (di prua metà lunghezza, all'inglese metà larghezza).
  const half = (b: AlignBerth) => ((alongside ? b.beamCm : b.lengthCm) / 200) * pxPerMeter;
  // Da che parte, di traverso, guarda la prua (+1 verso «left», -1 al contrario, 0 = non si sa o all'inglese).
  const facing = (b: AlignBerth): number => {
    if (alongside || !b.bow) return 0;
    const v = bowVector(b.angle, b.bow);
    const c = v.x * left.x + v.y * left.y;
    return Math.abs(c) < 0.5 ? 0 : Math.sign(c);
  };
  // Dove sta la poppa (o, senza freccia, il centro) di traverso: le file si riconoscono da lì.
  const anchor = (b: AlignBerth) => across(b) - facing(b) * half(b);

  // File: prima per verso della prua, poi dove, di traverso, c'è uno stacco di più di mezzo posto.
  const lengthPx = (median(berths.map((b) => (alongside ? b.beamCm : b.lengthCm))) / 100) * pxPerMeter;
  const rows: AlignBerth[][] = [];
  for (const side of [-1, 0, 1]) {
    const group = berths.filter((b) => facing(b) === side).sort((p, q) => anchor(p) - anchor(q));
    if (group.length === 0) continue;
    rows.push([group[0]]);
    for (let i = 1; i < group.length; i++) {
      if (anchor(group[i]) - anchor(group[i - 1]) > 0.5 * lengthPx) rows.push([]);
      rows[rows.length - 1].push(group[i]);
    }
  }

  // Lungo la fila i posti si toccano: ognuno occupa la sua larghezza (all'inglese la sua lunghezza), senza spazi in mezzo.
  const widthPx = (b: AlignBerth) => ((alongside ? b.lengthCm : b.beamCm) / 100) * pxPerMeter;
  const start = Math.min(...berths.map(along));
  const lineAngle = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  const angle = normalizeAngle(alongside ? lineAngle + 90 : lineAngle);
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);

  return rows.flatMap((row) => {
    // Estremità già più in linea: poppa (-1), centro (0) o prua (+1), a parità la poppa.
    const sgn = facing(row[0]);
    const ref =
      sgn === 0
        ? 0
        : ([-1, 0, 1] as const)
            .map((k) => ({ k, spread: spread(row.map((b) => across(b) + k * sgn * half(b))) }))
            .reduce((best, c) => (c.spread < best.spread - 1e-6 ? c : best)).k;
    const edge = median(row.map((b) => across(b) + ref * sgn * half(b)));
    const ordered = [...row].sort((p, q) => compareCodes(p.code, q.code));
    let t = start;
    return ordered.map((b, k) => {
      if (k > 0) t += (widthPx(ordered[k - 1]) + widthPx(b)) / 2;
      const offset = edge - ref * sgn * half(b);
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
 * «Allinea prua / centro / poppa»: ogni posto scivola solo avanti o indietro lungo la sua freccia, finché la prua (o il centro, o
 * la poppa) sta sulla stessa linea degli altri; angolo e posizione lungo la fila non cambiano. I posti che guardano dalla stessa
 * parte si allineano tra loro (i due lati di un pontile ognuno per sé). La linea è dove sta già la maggior parte delle estremità
 * (mediana), così i posti già in linea restano fermi. Rifarlo non sposta più niente.
 */
export function alignBerthEnds(berths: (AlignBerth & { bow: 1 | -1 })[], pxPerMeter: number, ends: AlignEnds): Placement[] {
  if (berths.length < 2 || pxPerMeter <= 0) return [];
  const k = ends === "prua" ? 1 : ends === "poppa" ? -1 : 0;
  const items = berths.map((b) => ({ b, v: bowVector(b.angle, b.bow), half: (b.lengthCm / 200) * pxPerMeter }));
  // Gruppi di posti che guardano dalla stessa parte (frecce entro 60° l'una dall'altra).
  const groups: (typeof items)[] = [];
  for (const it of items) {
    const g = groups.find((list) => list[0].v.x * it.v.x + list[0].v.y * it.v.y > 0.5);
    if (g) g.push(it);
    else groups.push([it]);
  }
  return groups.flatMap((group) => {
    // Direzione media della prua del gruppo: la linea comune è perpendicolare a questa.
    const sx = group.reduce((s, it) => s + it.v.x, 0);
    const sy = group.reduce((s, it) => s + it.v.y, 0);
    const n = Math.hypot(sx, sy) || 1;
    const u = { x: sx / n, y: sy / n };
    const end = (it: (typeof items)[number]) => ({ x: it.b.x + k * it.half * it.v.x, y: it.b.y + k * it.half * it.v.y });
    const proj = (p: Point) => p.x * u.x + p.y * u.y;
    const target = median(group.map((it) => proj(end(it))));
    return group.map((it) => {
      const along = it.v.x * u.x + it.v.y * u.y || 1;
      const shift = (target - proj(end(it))) / along;
      return { id: it.b.id, x: round1(it.b.x + shift * it.v.x), y: round1(it.b.y + shift * it.v.y), angle: it.b.angle };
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
