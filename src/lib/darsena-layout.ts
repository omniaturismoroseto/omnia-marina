// Viste «Pontili» e «Riquadri» della Mappa: i posti di una darsena divisi per banchina o pontile, in file dritte.
// Funzioni pure (anche nei test).

export interface LayoutBerth {
  id: string;
  sectionId: string | null;
  side: "sx" | "dx";
  position: number;
  code: string;
}

export interface DarsenaStructure<B extends LayoutBerth> {
  id: string;
  name: string;
  /** Posti sopra la barra (lato sinistro), da sinistra a destra. Vuoto per una banchina. */
  top: B[];
  /** Posti sotto la barra (lato destro, o tutti i posti di una banchina). */
  bottom: B[];
  /** Posti su un lato solo: la barra sta in alto, come una banchina. */
  quay: boolean;
}

const byPosition = <B extends LayoutBerth>(a: B, b: B) => a.position - b.position || a.code.localeCompare(b.code, "it", { numeric: true });

/**
 * Le strutture della darsena nell'ordine delle banchine e dei pontili; i posti fuori dalle strutture fanno una struttura col
 * nome della darsena. Con posti su un lato solo la struttura è una banchina (tutti sotto la barra).
 */
export function darsenaStructures<B extends LayoutBerth>(darsena: {
  id: string;
  name: string;
  sections: { id: string; label: string }[];
  berths: B[];
}): DarsenaStructure<B>[] {
  const groups: { id: string; name: string; berths: B[] }[] = darsena.sections.map((s) => ({ id: s.id, name: s.label, berths: [] }));
  const loose: B[] = [];
  const bySection = new Map(groups.map((g) => [g.id, g]));
  for (const b of darsena.berths) {
    const group = b.sectionId ? bySection.get(b.sectionId) : undefined;
    if (group) group.berths.push(b);
    else loose.push(b);
  }
  if (loose.length > 0) groups.push({ id: darsena.id, name: darsena.name, berths: loose });
  return groups
    .filter((g) => g.berths.length > 0)
    .map((g) => {
      const top = g.berths.filter((b) => b.side === "sx").sort(byPosition);
      const bottom = g.berths.filter((b) => b.side === "dx").sort(byPosition);
      if (top.length === 0 || bottom.length === 0) return { id: g.id, name: g.name, top: [], bottom: [...top, ...bottom].sort(byPosition), quay: true };
      return { id: g.id, name: g.name, top, bottom, quay: false };
    });
}

/** Divide una struttura lunga in pezzi di al massimo `size` posti per lato, così sul telefono le barche restano grandi. */
export function chunkStructure<B extends LayoutBerth>(s: DarsenaStructure<B>, size: number): { top: B[]; bottom: B[] }[] {
  const n = Math.max(s.top.length, s.bottom.length);
  const out: { top: B[]; bottom: B[] }[] = [];
  for (let i = 0; i < n; i += size) out.push({ top: s.top.slice(i, i + size), bottom: s.bottom.slice(i, i + size) });
  return out;
}

/** Viste della Mappa: la pianta (schema o foto) o le due viste per darsena. */
export type MapView = "mappa" | "foto" | "pontili" | "riquadri";
export const MAP_VIEWS: MapView[] = ["mappa", "foto", "pontili", "riquadri"];
export const MAP_VIEW_COOKIE = "mappa_vista";

/** La vista scelta: quella dell'indirizzo, se no l'ultima usata (cookie), se no la mappa. */
export function pickMapView(fromUrl: string | undefined, fromCookie: string | undefined, hasPlan: boolean): MapView {
  const valid = (v: string | undefined): v is MapView => !!v && (MAP_VIEWS as string[]).includes(v) && (hasPlan || v !== "foto");
  if (valid(fromUrl)) return fromUrl;
  if (valid(fromCookie)) return fromCookie;
  return "mappa";
}
