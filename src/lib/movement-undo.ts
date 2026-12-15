/** «Annulla» un movimento di banchina: vale per questi minuti da quando è stato registrato. */
export const UNDO_MINUTES = 15;

/** Se un movimento registrato a `recordedAt` si può ancora annullare adesso (`now`). Senza data (movimenti vecchi) no. */
export function undoOpen(recordedAt: Date | null, now: Date): boolean {
  if (!recordedAt) return false;
  const age = now.getTime() - recordedAt.getTime();
  return age >= -60_000 && age <= UNDO_MINUTES * 60_000;
}

/** Stato della barca dopo il movimento: «Annulla» vale solo se il contratto è ancora così. */
export const PRESENCE_AFTER = { arrivo: "in_porto", uscita: "fuori", rientro: "in_porto", partenza: "partito" } as const;
