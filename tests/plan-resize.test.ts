import { describe, expect, it } from "vitest";
import { keepPierEnd } from "@/lib/plan-resize";

// 10 px per metro. Pontile orizzontale a y = 0, da x = 0 a x = 300.
const line = { a: { x: 0, y: 0 }, b: { x: 300, y: 0 } };

describe("misure cambiate: il posto resta attaccato al pontile", () => {
  it("di prua, sotto il pontile: allungandolo di 2 m il centro scende di 1 m", () => {
    // A 0° il lato lungo è verticale: posto da 10 m con il centro 6 m sotto il pontile (estremità a 1 m).
    const at = keepPierEnd({ x: 50, y: 60, angle: 0, lengthCm: 1000, beamCm: 400 }, { lengthCm: 1200, beamCm: 400 }, line, 10);
    expect(at).toEqual({ x: 50, y: 70 });
  });

  it("di prua, sopra il pontile (e girato): accorciandolo il centro si avvicina", () => {
    const at = keepPierEnd({ x: 50, y: -60, angle: 180, lengthCm: 1000, beamCm: 400 }, { lengthCm: 800, beamCm: 400 }, line, 10);
    expect(at.x).toBeCloseTo(50, 1);
    expect(at.y).toBeCloseTo(-50, 1);
  });

  it("all'inglese conta la larghezza, di traverso al pontile", () => {
    // A 90° il lato lungo è orizzontale, parallelo al pontile.
    const at = keepPierEnd({ x: 50, y: 30, angle: 90, lengthCm: 1000, beamCm: 400 }, { lengthCm: 1200, beamCm: 500 }, line, 10);
    expect(at.x).toBeCloseTo(50, 1);
    expect(at.y).toBeCloseTo(35, 1);
  });

  it("senza linea o senza cambi resta dov'è", () => {
    const b = { x: 50, y: 60, angle: 0, lengthCm: 1000, beamCm: 400 };
    expect(keepPierEnd(b, { lengthCm: 1200, beamCm: 400 }, null, 10)).toEqual({ x: 50, y: 60 });
    expect(keepPierEnd(b, { lengthCm: 1000, beamCm: 500 }, line, 10)).toEqual({ x: 50, y: 60 });
  });
});
