import type { BerthStatus, ContractType } from "@/db/schema";
import type { BerthState } from "@/server/board";

// Dati che la pagina Pontili e posti passa all'interfaccia (tutti già filtrati per il porto della sessione).

/** Banchina o pontile di una darsena (`pier_sections`). */
export interface ManagerSection {
  id: string;
  label: string;
  kind: "banchina" | "pontile";
}

export interface ManagerPier {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  baseRate: boolean;
  sections: ManagerSection[];
  /** Contratti attivi in corso o futuri sui suoi posti. */
  contracts: number;
  /** Ultima modifica salvata da annullare («Indietro») e prima annullata da rifare («Avanti»), descritte. */
  history: { undo: string | null; redo: string | null };
}

export interface ManagerOccupant {
  contractId: string;
  number: string | null;
  type: ContractType;
  startDate: string;
  endDate: string;
  boatName: string;
  ownerName: string;
  ownerPhone: string | null;
}

export interface ManagerBerth {
  id: string;
  code: string;
  pierId: string;
  sectionId: string | null;
  side: "sx" | "dx";
  position: number;
  /** Modulo della pianta (parte staccata del pontile o tratto), come nell'editor della Mappa del porto; null senza pianta. */
  module: number | null;
  categoryId: string | null;
  lengthCm: number;
  beamCm: number;
  draftCm: number | null;
  hasWater: boolean;
  hasPower: boolean;
  status: BerthStatus;
  notes: string | null;
  /** Stato di oggi, come sulla mappa. */
  state: BerthState;
  occupant: ManagerOccupant | null;
  /** Numero del contratto attivo sul posto (in corso o futuro), «bozza» se non ha numero; null senza. Con un contratto attivo il codice non cambia. */
  activeContract: string | null;
}

export interface ManagerCategory {
  id: string;
  name: string;
  /** «II (8,00 × 2,90 m)» */
  label: string;
  /** Misure della categoria: scegliendola, lunghezza e larghezza del posto le prendono. */
  maxLengthCm: number;
  maxBeamCm: number;
}

/** Una struttura della scheda: una banchina, un pontile o i posti della darsena non ancora divisi in strutture. */
export interface ManagerUnit {
  /** Id della banchina o del pontile; null = posti della darsena fuori dalle strutture. */
  sectionId: string | null;
  kind: "banchina" | "pontile" | null;
  title: string;
  label: string;
  berths: ManagerBerth[];
}

/** Chiave del nome di un modulo della pianta: pontile, tratto (vuoto = fuori dai tratti) e numero del modulo. */
export function moduleKey(pierId: string, sectionId: string | null, module: number): string {
  return `${pierId}:${sectionId ?? ""}:${module}`;
}
