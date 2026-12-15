/** Ricerca della pagina Banchina: per codice del posto, nome della barca o del proprietario. Funzione pura (anche nei test). */

export type DockSearchRow = {
  contractId: string;
  presence: "atteso" | "in_porto" | "fuori" | "partito";
  endDate: string;
  boatId: string;
  boatName: string;
  lengthCm: number;
  beamCm: number;
  ownerName: string;
  ownerPhone: string | null;
  berthId: string | null;
  berthCode: string | null;
};

export type DockSearchBerth = { id: string; code: string; inService: boolean };

export type DockSearchResult = { kind: "boat"; row: DockSearchRow } | { kind: "berth"; berth: DockSearchBerth };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s\-_.]/g, "");

/**
 * Prima il posto con il codice esatto (la sua barca, o il posto libero), poi i codici che iniziano così, poi barche e proprietari
 * che contengono il testo. Al massimo `limit` risultati.
 */
export function dockSearch(query: string, rows: DockSearchRow[], berths: DockSearchBerth[], limit = 8): DockSearchResult[] {
  const q = norm(query);
  if (!q) return [];
  const byBerth = new Map(rows.filter((r) => r.berthId).map((r) => [r.berthId as string, r]));
  const scored: { score: number; key: string; result: DockSearchResult }[] = [];
  const seen = new Set<string>();
  const push = (score: number, key: string, result: DockSearchResult) => {
    const id = result.kind === "boat" ? `c:${result.row.contractId}` : `b:${result.berth.id}`;
    if (seen.has(id)) return;
    seen.add(id);
    scored.push({ score, key, result });
  };

  for (const b of berths) {
    const code = norm(b.code);
    const score = code === q ? 0 : code.startsWith(q) ? 1 : -1;
    if (score < 0) continue;
    const row = byBerth.get(b.id);
    push(score, b.code, row ? { kind: "boat", row } : { kind: "berth", berth: b });
  }
  for (const r of rows) {
    if (norm(r.boatName).includes(q)) push(norm(r.boatName).startsWith(q) ? 2 : 3, r.boatName, { kind: "boat", row: r });
    else if (norm(r.ownerName).includes(q)) push(4, r.ownerName, { kind: "boat", row: r });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.key.localeCompare(b.key, "it", { numeric: true }))
    .slice(0, limit)
    .map((s) => s.result);
}
