// Contratto attivo modificato: le rate dell'ormeggio si adeguano al nuovo canone. Funzione pura, provata nei test.
// Le rate con un incasso (anche parziale) restano come sono; quelle mai incassate si ridividono il resto in parti uguali, alle stesse
// scadenze. Se non ce ne sono e il canone sale, nasce un addebito per la differenza; se scende sotto il già incassato, resta da rimborsare.

export interface RebaseCharge {
  id: string;
  grossCents: number;
  paidCents: number;
  dueDate: string;
}

export interface RebasePlan {
  /** Rate mai incassate con il nuovo importo (solo quelle che cambiano). */
  updates: { id: string; grossCents: number }[];
  /** Rate mai incassate da annullare (il canone è già coperto). */
  cancel: string[];
  /** Addebito da aggiungere per la differenza (0 = nessuno). */
  extraCents: number;
  /** Già incassato oltre il nuovo canone: da rimborsare in contabilità. */
  refundCents: number;
}

export function rebaseInstalments(list: RebaseCharge[], newTotalCents: number): RebasePlan {
  const kept = list.filter((c) => c.paidCents > 0);
  const free = list.filter((c) => c.paidCents <= 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
  const remaining = newTotalCents - kept.reduce((s, c) => s + c.grossCents, 0);
  const plan: RebasePlan = { updates: [], cancel: [], extraCents: 0, refundCents: 0 };
  if (remaining <= 0) {
    plan.cancel = free.map((c) => c.id);
    plan.refundCents = Math.max(0, -remaining);
    return plan;
  }
  if (free.length === 0) {
    plan.extraCents = remaining;
    return plan;
  }
  const base = Math.floor(remaining / free.length);
  free.forEach((c, i) => {
    const grossCents = i === free.length - 1 ? remaining - base * (free.length - 1) : base;
    if (grossCents !== c.grossCents) plan.updates.push({ id: c.id, grossCents });
  });
  return plan;
}
