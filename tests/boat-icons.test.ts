import { describe, expect, it } from "vitest";
import { boatIcon } from "../src/lib/boat-icons";
import { BOAT_TYPE_LABEL, type BoatType } from "../src/lib/labels";

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe("barche viste dall'alto", () => {
  it("ogni tipo e ogni misura dà un disegno con numeri validi, dentro la barca", () => {
    for (const type of Object.keys(BOAT_TYPE_LABEL) as BoatType[]) {
      for (const lengthM of [4.5, 10, 18]) {
        const L = lengthM * 10;
        const B = L / 3;
        const icon = boatIcon(type, lengthM, L, B);
        expect(icon.parts.length).toBeGreaterThan(0);
        for (const d of [icon.hull, ...icon.parts.map((p) => p.d)]) {
          const values = numbers(d);
          expect(values.every(Number.isFinite)).toBe(true);
          // Le coordinate stanno nella barca (un poco di margine per poppa arrotondata e fuoribordo).
          expect(Math.max(...values.map(Math.abs))).toBeLessThanOrEqual(L * 0.53);
        }
      }
    }
  });

  it("il disegno cambia con la lunghezza", () => {
    const small = boatIcon("motore", 5, 50, 20);
    const medium = boatIcon("motore", 10, 50, 20);
    const large = boatIcon("motore", 16, 50, 20);
    expect(new Set([small.parts[0].d, medium.parts[0].d, large.parts[0].d]).size).toBe(3);
    // Vela grande: due ruote del timone in più.
    expect(boatIcon("vela", 14, 50, 20).parts.length).toBe(boatIcon("vela", 10, 50, 20).parts.length + 2);
  });

  it("«altro» si disegna come una barca a motore", () => {
    expect(boatIcon("altro", 9, 50, 20)).toEqual(boatIcon("motore", 9, 50, 20));
  });
});
