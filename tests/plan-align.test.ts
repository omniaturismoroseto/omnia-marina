import { describe, expect, it } from "vitest";
import { BERTH_MIN_SHARE, alignRows, stretchRows, type AlignBerth } from "@/lib/plan-align";

// 10 px per metro; posti da 10 × 4 m (100 × 40 px), pontile orizzontale (posti a 0°).
const b = (code: string, x: number, y: number, angle = 0): AlignBerth => ({ id: code, code, x, y, angle, lengthCm: 1000, beamCm: 400 });

describe("allinea in fila", () => {
  it("rimette dritta una fila storta: stessa linea, passo uguale, stesso angolo, in ordine di codice", () => {
    const out = alignRows([b("R1", 0, 3, 4), b("R3", 95, -6, -5), b("R2", 52, 8, 2), b("R4", 150, 0, 1)], 10);
    const at = Object.fromEntries(out.map((p) => [p.id, p]));
    // Tutti sulla retta tra il primo e l'ultimo (scarto sotto 1 px).
    const slope = (at.R4.y - at.R1.y) / (at.R4.x - at.R1.x);
    for (const p of out) expect(Math.abs(at.R1.y + slope * (p.x - at.R1.x) - p.y)).toBeLessThan(1);
    expect(new Set(out.map((p) => p.angle)).size).toBe(1);
    expect(at.R2.x - at.R1.x).toBeCloseTo(at.R3.x - at.R2.x, 0);
    expect(at.R3.x - at.R2.x).toBeCloseTo(at.R4.x - at.R3.x, 0);
    expect(at.R1.x).toBeLessThan(at.R2.x);
  });

  it("i posti si mettono uno accanto all'altro, senza spazi né sovrapposti", () => {
    const out = alignRows([b("A1", 0, 0), b("A2", 10, 0), b("A3", 20, 0)], 10);
    expect(out[1].x - out[0].x).toBeCloseTo(40, 0);
  });

  it("due file una di fronte all'altra restano due file, allineate dalla stessa radice", () => {
    const out = alignRows([b("S1", 0, 0), b("S2", 45, 4), b("D1", 3, 125), b("D2", 50, 118)], 10);
    const at = Object.fromEntries(out.map((p) => [p.id, p]));
    expect(Math.abs(at.S1.y - at.S2.y)).toBeLessThan(1);
    expect(Math.abs(at.D1.y - at.D2.y)).toBeLessThan(1);
    expect(at.D1.y - at.S1.y).toBeGreaterThan(100);
    expect(at.S1.x).toBeCloseTo(at.D1.x, 0);
  });

  it("posti di misure diverse: allineati sulla prua, sul lato del pontile o al centro", () => {
    // Pontile sopra la fila (y = -80): un posto da 14 m (140 px) tra due da 10 m, tutti col centro a y = 0.
    const long = { ...b("P2", 50, 0), lengthCm: 1400 };
    const row = [b("P1", 0, 0), long, b("P3", 100, 0)];
    const line = { a: { x: -50, y: -80 }, b: { x: 200, y: -80 } };
    const end = (out: { id: string; y: number }[], id: string, sign: number) => {
      const p = out.find((o) => o.id === id)!;
      return p.y + sign * (id === "P2" ? 70 : 50);
    };
    // Sulla prua: le estremità lontane dal pontile (in basso) in linea.
    const prua = alignRows(row, 10, "prua", line);
    expect(end(prua, "P2", 1)).toBeCloseTo(end(prua, "P1", 1), 0);
    expect(end(prua, "P3", 1)).toBeCloseTo(end(prua, "P1", 1), 0);
    // Sul lato del pontile: le estremità verso il pontile (in alto) in linea.
    const pier = alignRows(row, 10, "pontile", line);
    expect(end(pier, "P2", -1)).toBeCloseTo(end(pier, "P1", -1), 0);
    // Al centro: centri in linea.
    const mid = alignRows(row, 10, "centro", line);
    expect(mid.find((o) => o.id === "P2")!.y).toBeCloseTo(mid.find((o) => o.id === "P1")!.y, 0);
  });

  it("due file senza linea: il pontile sta tra le due file", () => {
    const row = [b("S1", 0, 0), { ...b("S2", 50, 0), lengthCm: 1400 }, b("D1", 0, 160), { ...b("D2", 50, 160), lengthCm: 1400 }];
    const out = Object.fromEntries(alignRows(row, 10, "prua").map((p) => [p.id, p]));
    // Fila in alto: prua verso l'alto (lontano dall'altra fila); fila in basso: verso il basso.
    expect(out.S2.y - 70).toBeCloseTo(out.S1.y - 50, 0);
    expect(out.D2.y + 70).toBeCloseTo(out.D1.y + 50, 0);
  });

  it("posti distanziati si avvicinano fino a toccarsi, ognuno largo quanto è", () => {
    // Larghezze 4, 5 e 4 m (40, 50, 40 px), prima con 30 px di spazio tra uno e l'altro.
    const out = Object.fromEntries(alignRows([b("G1", 0, 0), { ...b("G2", 75, 0), beamCm: 500 }, b("G3", 150, 0)], 10).map((p) => [p.id, p]));
    expect(out.G2.x - out.G1.x).toBeCloseTo(45, 0);
    expect(out.G3.x - out.G2.x).toBeCloseTo(45, 0);
  });

  it("con meno di due posti non fa niente", () => {
    expect(alignRows([b("A1", 0, 0)], 10)).toEqual([]);
  });
});

describe("allunga o accorcia la fila", () => {
  // Fila storta di 6 posti larghi 4 m (40 px), passo 50 px.
  const row = [0, 1, 2, 3, 4, 5].map((i) => b(`L${i + 1}`, i * 50, i % 2 ? 6 : -5, i % 2 ? 3 : -2));

  it("allungando restano in fila, nello stesso ordine, più distanziati", () => {
    const out = stretchRows(row, 10, 10)!;
    const at = Object.fromEntries(out.placements.map((p) => [p.id, p]));
    // Tutti sulla retta tra il primo e l'ultimo (scarto sotto 1 px).
    const slope = (at.L6.y - at.L1.y) / (at.L6.x - at.L1.x);
    for (const p of out.placements) expect(Math.abs(at.L1.y + slope * (p.x - at.L1.x) - p.y)).toBeLessThan(1);
    const xs = ["L1", "L2", "L3", "L4", "L5", "L6"].map((c) => at[c].x);
    expect(xs).toEqual([...xs].sort((p, q) => p - q));
    expect(xs[5] - xs[0]).toBeGreaterThan(330);
  });

  it("accorciando non si sovrappongono mai", () => {
    const out = stretchRows(row, 10, -30)!;
    const xs = out.placements.map((p) => p.x).sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(40);
  });

  it("i posti barca si stringono fino al 40% della loro larghezza, non oltre", () => {
    const out = stretchRows(row, 10, -100, BERTH_MIN_SHARE)!;
    const xs = out.placements.map((p) => p.x).sort((p, q) => p - q);
    // Passo minimo: 40% di 4 m = 1,6 m (16 px); sotto i 40 px della larghezza massima.
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(15.9);
      expect(xs[i] - xs[i - 1]).toBeLessThan(40);
    }
  });

  it("due file restano due file", () => {
    const two = [...row, ...row.map((r) => ({ ...r, id: `D${r.id}`, code: `D${r.code}`, y: r.y + 130 }))];
    const out = stretchRows(two, 10, 5)!;
    const ys = [...new Set(out.placements.map((p) => Math.round(p.y / 10)))];
    expect(ys.length).toBe(2);
  });
});
