import { describe, expect, it } from "vitest";
import { BERTH_MIN_SHARE, alignBerthEnds, alignRows, stretchRows, type AlignBerth } from "@/lib/plan-align";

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

  it("un posto lungo resta nella fila e le estremità restano allineate come sono; rifarlo non sposta niente", () => {
    // Banchina sopra (y < 0), prue verso il basso (bow +1 a 0°): poppe a y = -50, un posto da 25 m tra posti da 10 m.
    const row = [1, 2, 3, 4, 5, 6].map((i) => {
      const lengthCm = i === 5 ? 2500 : 1000;
      return { ...b(`T${i}`, (i - 1) * 40, lengthCm / 20 - 50), lengthCm, bow: 1 as const };
    });
    const once = alignRows(row, 10);
    const again = alignRows(
      row.map((r) => ({ ...r, ...once.find((p) => p.id === r.id)! })),
      10,
    );
    expect(again).toEqual(once);
    // Poppe ancora in linea (y = -50), il posto lungo sporge solo dalla parte della prua.
    for (const p of once) expect(p.y - (p.id === "T5" ? 125 : 50)).toBeCloseTo(-50, 0);
  });

  it("i due lati di un pontile (frecce opposte) restano due file, anche con posti lunghi", () => {
    const row = [
      { ...b("S1", 0, -60), bow: -1 as const },
      { ...b("S2", 40, -110), lengthCm: 2000, bow: -1 as const },
      { ...b("D1", 0, 60), bow: 1 as const },
      { ...b("D2", 40, 60), bow: 1 as const },
    ];
    const out = Object.fromEntries(alignRows(row, 10).map((p) => [p.id, p]));
    // Lato in alto: poppe (verso il pontile, y = -10) in linea; lato in basso: tutti a y = 60.
    expect(out.S1.y + 50).toBeCloseTo(-10, 0);
    expect(out.S2.y + 100).toBeCloseTo(-10, 0);
    expect(out.D1.y).toBeCloseTo(60, 0);
    expect(out.D2.y).toBeCloseTo(60, 0);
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

describe("allinea prua, centro o poppa", () => {
  // Fila storta di prua (frecce verso il basso), un posto da 25 m tra posti da 10 m.
  const row = [
    { ...b("T1", 0, 10), bow: 1 as const },
    { ...b("T2", 40, -5), bow: 1 as const },
    { ...b("T3", 80, 120), lengthCm: 2500, bow: 1 as const },
    { ...b("T4", 120, 0), bow: 1 as const },
  ];
  const ends = (out: { id: string; y: number }[], k: number) => out.map((p) => p.y + (k * (p.id === "T3" ? 2500 : 1000)) / 20);

  it("sulla prua, sulla poppa o al centro: le estremità in linea, posizione lungo la fila e angolo invariati", () => {
    for (const [mode, k] of [
      ["prua", 1],
      ["poppa", -1],
      ["centro", 0],
    ] as const) {
      const out = alignBerthEnds(row, 10, mode);
      const e = ends(out, k);
      for (const v of e) expect(v).toBeCloseTo(e[0], 5);
      for (const p of out) {
        const before = row.find((r) => r.id === p.id)!;
        expect(p.x).toBeCloseTo(before.x, 5);
        expect(p.angle).toBe(before.angle);
      }
    }
  });

  it("la linea è dove sta la maggior parte delle estremità, e rifarlo non sposta niente", () => {
    const out = alignBerthEnds(row, 10, "poppa");
    // Poppe a -40, -55, -5 e -50: la mediana è -45 (il posto lungo, fuori linea, si sposta; gli altri quasi niente).
    expect(ends(out, -1)[0]).toBeCloseTo(-45, 5);
    const again = alignBerthEnds(
      row.map((r) => ({ ...r, ...out.find((p) => p.id === r.id)! })),
      10,
      "poppa",
    );
    expect(again).toEqual(out);
  });

  it("i posti con la freccia opposta si allineano per conto loro", () => {
    const two = [...row, { ...b("D1", 0, 200), bow: -1 as const }, { ...b("D2", 40, 230), bow: -1 as const }];
    const out = Object.fromEntries(alignBerthEnds(two, 10, "poppa").map((p) => [p.id, p]));
    // Lato opposto: poppe verso il basso (y + 50) in linea tra loro, a metà tra 250 e 280.
    expect(out.D1.y + 50).toBeCloseTo(265, 5);
    expect(out.D2.y + 50).toBeCloseTo(265, 5);
  });
});
