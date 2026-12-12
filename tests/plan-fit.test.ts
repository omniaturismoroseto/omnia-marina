import { describe, expect, it } from "vitest";
import { FENDER_MARGIN_CM, fitBerths, type FitBerth } from "@/lib/plan-fit";

// 10 px per metro; banchina orizzontale, posti di prua a 0° larghi al massimo 2,5 m, passo 2 m (banchina più corta: 10 posti in 20 m).
const unit = { id: "B", d: { x: 1, y: 0 }, berthIds: [] as string[] };
const row = (boats: (FitBerth["boat"] | null)[]): FitBerth[] =>
  boats.map((boat, i) => ({ id: `P${i + 1}`, x: 10 + i * 20, y: 0, angle: 0, lengthCm: 1000, beamCm: 250, boat }));
const fit = (berths: FitBerth[], widthOnly = false) =>
  fitBerths([{ ...unit, berthIds: berths.map((b) => b.id) }], berths, 10, { widthOnly });

describe("posti adattati alla banchina", () => {
  it("banchina più corta delle larghezze massime: i posti liberi si dividono lo spazio", () => {
    const out = fit(row(Array(10).fill(null)));
    for (const p of out.places.values()) expect(p.alongPx).toBeCloseTo(20, 5);
    expect(out.fullUnits.size).toBe(0);
  });

  it("una barca assegnata prende la sua larghezza più i parabordi, gli altri il resto", () => {
    const berths = row([{ lengthCm: 900, beamCm: 300 }, ...Array(9).fill(null)]);
    const out = fit(berths);
    expect(out.places.get("P1")!.alongPx).toBeCloseTo((300 + FENDER_MARGIN_CM) / 10, 5);
    const free = (200 - (300 + FENDER_MARGIN_CM) / 10) / 9;
    expect(out.places.get("P2")!.alongPx).toBeCloseTo(free, 5);
    // In fila, senza sovrapposizioni, dentro la banchina.
    const xs = berths.map((b) => out.places.get(b.id)!);
    for (let i = 1; i < xs.length; i++) expect(xs[i].x - xs[i - 1].x).toBeCloseTo((xs[i].alongPx + xs[i - 1].alongPx) / 2, 5);
    expect(xs[0].x - xs[0].alongPx / 2).toBeCloseTo(0, 5);
  });

  it("i posti liberi non superano la loro larghezza massima", () => {
    const berths = row([{ lengthCm: 600, beamCm: 100 }, ...Array(9).fill(null)]);
    const out = fit(berths);
    expect(out.places.get("P5")!.alongPx).toBeLessThanOrEqual(25 + 1e-9);
  });

  it("barche che non ci stanno: la banchina è segnalata e i posti si stringono in proporzione", () => {
    const out = fit(row(Array(10).fill({ lengthCm: 1000, beamCm: 300 })));
    expect(out.fullUnits.has("B")).toBe(true);
    expect(out.fullBerths.size).toBe(10);
    const total = [...out.places.values()].reduce((s, p) => s + p.alongPx, 0);
    expect(total).toBeCloseTo(200, 5);
  });

  it("nell'editor i posti restano dove sono e si stringono solo dove serve", () => {
    const berths = row(Array(10).fill(null));
    const out = fit(berths, true);
    for (const b of berths) {
      const p = out.places.get(b.id)!;
      expect(p.x).toBe(b.x);
      expect(p.alongPx).toBeCloseTo(20, 5);
    }
  });

  it("nell'editor un posto più largo, a contatto con gli altri, resta alla sua larghezza", () => {
    // Larghezze 2,5 / 4 / 2,5 m, centri a contatto (1 px = 10 cm): nessun vuoto attorno al posto largo.
    const berths: FitBerth[] = [
      { id: "P1", x: 0, y: 0, angle: 0, lengthCm: 1000, beamCm: 250, boat: null },
      { id: "P2", x: 32.5, y: 0, angle: 0, lengthCm: 1600, beamCm: 400, boat: null },
      { id: "P3", x: 65, y: 0, angle: 0, lengthCm: 1000, beamCm: 250, boat: null },
    ];
    const out = fit(berths, true);
    expect(out.places.get("P1")!.alongPx).toBeCloseTo(25, 5);
    expect(out.places.get("P2")!.alongPx).toBeCloseTo(40, 5);
    expect(out.places.get("P3")!.alongPx).toBeCloseTo(25, 5);
  });

  it("nell'editor una fila accorciata stringe tutti i posti nella stessa proporzione", () => {
    const berths: FitBerth[] = [
      { id: "P1", x: 0, y: 0, angle: 0, lengthCm: 1000, beamCm: 250, boat: null },
      { id: "P2", x: 26, y: 0, angle: 0, lengthCm: 1600, beamCm: 400, boat: null },
      { id: "P3", x: 52, y: 0, angle: 0, lengthCm: 1000, beamCm: 250, boat: null },
    ];
    const out = fit(berths, true);
    expect(out.places.get("P1")!.alongPx).toBeCloseTo(20, 5);
    expect(out.places.get("P2")!.alongPx).toBeCloseTo(32, 5);
    expect(out.places.get("P3")!.alongPx).toBeCloseTo(20, 5);
  });
});
