/**
 * Ricerca della pagina Banchina: per codice del posto, nome o matricola della barca, nome del proprietario. Solo barche con il posto
 * oggi o con un contratto che comincia più avanti (mai vecchie barche o barche senza posto). Funzione pura (anche nei test).
 */

export type DockSearchRow = {
  contractId: string;
  presence: "atteso" | "in_porto" | "fuori" | "partito";
  endDate: string;
  boatId: string;
  boatName: string;
  registration?: string | null;
  lengthCm: number;
  beamCm: number;
  ownerName: string;
  ownerPhone: string | null;
  berthId: string | null;
  berthCode: string | null;
};

export type DockSearchBerth = { id: string; code: string; inService: boolean };

/** Una barca con un contratto attivo che comincia più avanti. */
export type DockSearchUpcoming = {
  contractId: string;
  startDate: string;
  boatId: string;
  boatName: string;
  registration: string | null;
  lengthCm: number;
  beamCm: number;
  ownerName: string;
  ownerPhone: string | null;
  berthId: string | null;
  berthCode: string | null;
};

export type DockSearchResult =
  | { kind: "boat"; row: DockSearchRow }
  | { kind: "berth"; berth: DockSearchBerth }
  | { kind: "upcoming"; row: DockSearchUpcoming };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s\-_.]/g, "");

/**
 * Prima il posto con il codice esatto (la sua barca, o il posto libero), poi i codici che iniziano così, poi barche e proprietari
 * che contengono il testo (nome, matricola, proprietario); le barche che arrivano più avanti vengono dopo quelle di oggi.
 * Al massimo `limit` risultati.
 */
export function dockSearch(
  query: string,
  rows: DockSearchRow[],
  berths: DockSearchBerth[],
  upcoming: DockSearchUpcoming[] = [],
  limit = 8,
): DockSearchResult[] {
  const q = norm(query);
  if (!q) return [];
  const byBerth = new Map(rows.filter((r) => r.berthId).map((r) => [r.berthId as string, r]));
  const scored: { score: number; key: string; result: DockSearchResult }[] = [];
  const seen = new Set<string>();
  const push = (score: number, key: string, result: DockSearchResult) => {
    const id = result.kind === "boat" ? `c:${result.row.contractId}` : result.kind === "berth" ? `b:${result.berth.id}` : `u:${result.row.contractId}`;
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
  // Nome che inizia così, nome che lo contiene, matricola, proprietario: punteggio (più basso = prima) o -1.
  const match = (name: string, registration: string | null | undefined, owner: string) => {
    const n = norm(name);
    if (n.startsWith(q)) return 2;
    if (n.includes(q)) return 3;
    if (registration && norm(registration).includes(q)) return 3;
    if (norm(owner).includes(q)) return 4;
    return -1;
  };
  for (const r of rows) {
    const score = match(r.boatName, r.registration, r.ownerName);
    if (score >= 0) push(score, score === 4 ? r.ownerName : r.boatName, { kind: "boat", row: r });
  }
  const today = new Set(rows.map((r) => r.boatId));
  for (const u of upcoming) {
    if (today.has(u.boatId)) continue;
    const score = match(u.boatName, u.registration, u.ownerName);
    if (score >= 0) push(score + 3, score === 4 ? u.ownerName : u.boatName, { kind: "upcoming", row: u });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.key.localeCompare(b.key, "it", { numeric: true }))
    .slice(0, limit)
    .map((s) => s.result);
}
