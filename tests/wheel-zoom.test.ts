import { describe, expect, it } from "vitest";
import { wheelZoomFactor } from "@/lib/wheel-zoom";

describe("wheelZoomFactor", () => {
  it("uno scatto della rotellina ingrandisce o riduce di circa il 20%", () => {
    expect(wheelZoomFactor(-100, 0, true)).toBeCloseTo(1.2);
    expect(wheelZoomFactor(100, 0, true)).toBeCloseTo(1 / 1.2);
    expect(wheelZoomFactor(-3, 1, true)).toBeCloseTo(1.2);
  });

  it("uno scatto riportato grande non fa un salto", () => {
    expect(wheelZoomFactor(-500, 0, true)).toBeCloseTo(1.2);
    expect(wheelZoomFactor(-1, 2, false)).toBeCloseTo(1.2);
  });

  it("il trackpad pizzicato ingrandisce a piccoli passi", () => {
    const f = wheelZoomFactor(-4, 0, true);
    expect(f).toBeGreaterThan(1);
    expect(f).toBeLessThan(1.05);
  });

  it("senza movimento non cambia niente", () => {
    expect(wheelZoomFactor(0, 0, true)).toBe(1);
  });
});
