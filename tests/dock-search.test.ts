import { describe, expect, it } from "vitest";
import { dockSearch, type DockSearchBerth, type DockSearchUpcoming, type DockSearchRow } from "@/lib/dock-search";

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
    expect(out.map((r) => (r.kind === "boat" ? r.row.boatName : r.kind === "berth" ? r.berth.code : r.row.boatName))).toEqual(["Albatros", "Bora"]);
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

  it("per matricola, e le barche che arrivano più avanti dopo quelle di oggi", () => {
    const withReg = [{ ...rows[0], registration: "RM 1234" }, rows[1]];
    const up = (contractId: string, boatId: string, boatName: string, registration: string, ownerName: string): DockSearchUpcoming => ({
      contractId,
      startDate: "2027-01-10",
      boatId,
      boatName,
      registration,
      lengthCm: 800,
      beamCm: 280,
      ownerName,
      ownerPhone: null,
      berthId: "p8",
      berthCode: "C8",
    });
    // Albatros ha anche un contratto futuro: compare una volta sola, con il posto di oggi.
    const upcoming = [up("9", "b-1", "Albatros", "RM 1234", "Nautica Levante"), up("8", "b-9", "Alba Chiara", "NA 77", "Bianchi Anna")];
    expect(dockSearch("rm1234", withReg, berths, upcoming)).toMatchObject([{ kind: "boat", row: { contractId: "1" } }]);
    expect(dockSearch("alba", withReg, berths, upcoming)).toMatchObject([
      { kind: "boat", row: { contractId: "1" } },
      { kind: "upcoming", row: { contractId: "8" } },
    ]);
    expect(dockSearch("bianchi", withReg, berths, upcoming)).toMatchObject([{ kind: "upcoming", row: { contractId: "8" } }]);
    expect(dockSearch("na 77", withReg, berths, upcoming)).toMatchObject([{ kind: "upcoming", row: { contractId: "8" } }]);
  });
});
