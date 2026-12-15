import { describe, expect, it } from "vitest";
import { dockSearch, type DockSearchBerth, type DockSearchRow } from "@/lib/dock-search";

const row = (id: string, boatName: string, ownerName: string, berthId: string | null, berthCode: string | null): DockSearchRow => ({
  contractId: id,
  presence: "in_porto",
  endDate: "2026-12-31",
  boatId: `b-${id}`,
  boatName,
  lengthCm: 1000,
  beamCm: 350,
  ownerName,
  ownerPhone: null,
  berthId,
  berthCode,
});
const berths: DockSearchBerth[] = [
  { id: "p7", code: "C7", inService: true },
  { id: "p70", code: "C70", inService: true },
  { id: "p8", code: "C8", inService: true },
  { id: "p9", code: "C9", inService: false },
];
const rows = [row("1", "Albatros", "Nautica Levante", "p7", "C7"), row("2", "Bora", "Rossi Mario", "p70", "C70")];

describe("cerca posto o barca", () => {
  it("il codice esatto viene prima, con la sua barca; poi i codici che iniziano così", () => {
    const out = dockSearch("c7", rows, berths);
    expect(out.map((r) => (r.kind === "boat" ? r.row.boatName : r.berth.code))).toEqual(["Albatros", "Bora"]);
  });

  it("posto senza barca: libero o non in servizio", () => {
    expect(dockSearch("C 8", rows, berths)).toEqual([{ kind: "berth", berth: berths[2] }]);
    expect(dockSearch("c9", rows, berths)[0]).toMatchObject({ kind: "berth", berth: { inService: false } });
  });

  it("per nome della barca o del proprietario, senza badare a maiuscole e accenti", () => {
    expect(dockSearch("albà", rows, berths)).toMatchObject([{ kind: "boat", row: { contractId: "1" } }]);
    expect(dockSearch("rossi", rows, berths)).toMatchObject([{ kind: "boat", row: { contractId: "2" } }]);
    expect(dockSearch("  ", rows, berths)).toEqual([]);
    expect(dockSearch("zzz", rows, berths)).toEqual([]);
  });
});
