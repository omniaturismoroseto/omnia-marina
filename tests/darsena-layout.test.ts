import { describe, expect, it } from "vitest";
import { chunkStructure, darsenaStructures, pickMapView, type LayoutBerth } from "@/lib/darsena-layout";

const b = (id: string, sectionId: string | null, side: "sx" | "dx", position: number): LayoutBerth => ({ id, sectionId, side, position, code: id });

describe("viste per darsena", () => {
  it("una struttura per banchina o pontile, nell'ordine; i posti fuori dalle strutture col nome della darsena", () => {
    const out = darsenaStructures({
      id: "d",
      name: "Darsena Nord",
      sections: [
        { id: "s1", label: "Pontile 1" },
        { id: "s2", label: "Vuoto" },
        { id: "s3", label: "Banchina" },
      ],
      berths: [b("A2", "s1", "dx", 1), b("A1", "s1", "sx", 1), b("A3", "s1", "sx", 2), b("T2", "s3", "dx", 2), b("T1", "s3", "dx", 1), b("X1", null, "sx", 1)],
    });
    expect(out.map((s) => s.name)).toEqual(["Pontile 1", "Banchina", "Darsena Nord"]);
    expect(out[0]).toMatchObject({ quay: false, top: [{ id: "A1" }, { id: "A3" }], bottom: [{ id: "A2" }] });
    // Posti su un lato solo: banchina, tutti sotto la barra e in ordine.
    expect(out[1]).toMatchObject({ quay: true, top: [], bottom: [{ id: "T1" }, { id: "T2" }] });
    expect(out[2]).toMatchObject({ quay: true, bottom: [{ id: "X1" }] });
  });

  it("le strutture lunghe vanno a capo a blocchi", () => {
    const top = Array.from({ length: 11 }, (_, i) => b(`S${i}`, null, "sx", i));
    const bottom = Array.from({ length: 9 }, (_, i) => b(`D${i}`, null, "dx", i));
    const chunks = chunkStructure({ id: "x", name: "x", top, bottom, quay: false }, 8);
    expect(chunks.map((c) => [c.top.length, c.bottom.length])).toEqual([
      [8, 8],
      [3, 1],
    ]);
  });

  it("vista: prima l'indirizzo, poi l'ultima usata; la foto solo con la pianta", () => {
    expect(pickMapView("pontili", "riquadri", true)).toBe("pontili");
    expect(pickMapView(undefined, "riquadri", true)).toBe("riquadri");
    expect(pickMapView("boh", undefined, true)).toBe("mappa");
    expect(pickMapView("foto", undefined, false)).toBe("mappa");
  });
});
