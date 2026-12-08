// Misure di un posto cambiate dalla scheda (uno o più posti): sulla pianta il posto resta attaccato al pontile e cambia
// verso l'acqua. Di prua si sposta lungo il suo lato lungo, all'inglese di traverso (conta la larghezza).
import { isAlongside, longAxis, type Point } from "./plan";

export interface ResizedBerth {
  x: number;
  y: number;
  /** Gradi; a 0° il lato lungo è verticale. */
  angle: number;
  lengthCm: number;
  beamCm: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Nuovo centro del posto dopo il cambio di misure, con l'estremità verso il pontile ferma. `line`: la linea del pontile (tracciata o
 * ricavata dai posti); senza linea il centro non cambia.
 */
export function keepPierEnd(
  berth: ResizedBerth,
  next: { lengthCm: number; beamCm: number },
  line: { a: Point; b: Point } | null,
  pxPerMeter: number,
): Point {
  const same = { x: berth.x, y: berth.y };
  if (!line || pxPerMeter <= 0) return same;
  const t = { x: line.b.x - line.a.x, y: line.b.y - line.a.y };
  if (Math.hypot(t.x, t.y) < 1e-6) return same;
  const u = longAxis(berth.angle);
  const alongside = isAlongside(berth.angle, t);
  // Direzione di traverso rispetto al pontile: di prua il lato lungo, all'inglese quello corto.
  const dir = alongside ? { x: -u.y, y: u.x } : u;
  const deltaCm = alongside ? next.beamCm - berth.beamCm : next.lengthCm - berth.lengthCm;
  if (deltaCm === 0) return same;
  // Da che parte della linea sta il posto, lungo `dir`: si allunga da quella parte (lontano dal pontile).
  const tl = Math.hypot(t.x, t.y);
  const n = { x: -t.y / tl, y: t.x / tl };
  const sideOfLine = Math.sign((berth.x - line.a.x) * n.x + (berth.y - line.a.y) * n.y);
  const s = Math.sign(dir.x * n.x + dir.y * n.y) * sideOfLine;
  if (s === 0) return same;
  const shift = ((deltaCm / 200) * pxPerMeter) * s;
  return { x: round1(berth.x + dir.x * shift), y: round1(berth.y + dir.y * shift) };
}
