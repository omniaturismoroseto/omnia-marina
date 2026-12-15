import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { berths, boats, dockRoundChecks, dockRounds, memberships, tasks } from "@/db/schema";
import { EVERYONE_TARGET, type TaskTarget } from "@/lib/task-assignee";
import { DomainError } from "./errors";
import { saveTaskPhoto, type TaskPhoto } from "./task-photos";

type Actor = { marinaId: string; userId: string };

export type TaskInput = {
  title: string;
  kind: "assistenza" | "manutenzione" | "segnalazione" | "servizio" | "lavoro";
  priority: "bassa" | "normale" | "alta";
  berthId: string | null;
  boatId: string | null;
  description: string | null;
};

/** Nuova segnalazione (con la foto, se c'è): posto e barca devono essere del porto. Restituisce l'identificativo. */
export async function createTaskRecord(
  tx: Tx,
  actor: Actor,
  input: TaskInput,
  photo: TaskPhoto | null = null,
  target: TaskTarget = EVERYONE_TARGET,
): Promise<string> {
  if (input.berthId) {
    const [b] = await tx.select({ id: berths.id }).from(berths).where(and(eq(berths.id, input.berthId), eq(berths.marinaId, actor.marinaId))).limit(1);
    if (!b) throw new DomainError("Posto barca non trovato.", "berthId");
  }
  if (input.boatId) {
    const [b] = await tx.select({ id: boats.id }).from(boats).where(and(eq(boats.id, input.boatId), eq(boats.marinaId, actor.marinaId))).limit(1);
    if (!b) throw new DomainError("Barca non trovata.", "boatId");
  }
  // La persona scelta deve lavorare in questo porto.
  if (target.userId) {
    const [m] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.userId, target.userId), eq(memberships.marinaId, actor.marinaId)))
      .limit(1);
    if (!m) throw new DomainError("Persona non trovata in questo porto.", "target");
  }
  const [task] = await tx
    .insert(tasks)
    .values({ marinaId: actor.marinaId, createdBy: actor.userId, ...input, assigneeRole: target.userId ? null : target.role, assigneeId: target.userId })
    .returning({ id: tasks.id });
  if (photo) await saveTaskPhoto(tx, actor.marinaId, task.id, photo);
  return task.id;
}

/** Dopo tante ore un giro non terminato si considera chiuso: il giorno dopo si comincia da capo. */
export const ROUND_MAX_HOURS = 12;

const stale = sql`${dockRounds.startedAt} < now() - make_interval(hours => ${ROUND_MAX_HOURS})`;
const fresh = sql`${dockRounds.startedAt} >= now() - make_interval(hours => ${ROUND_MAX_HOURS})`;

/** Giro finito: terminato o scaduto (per lo storico). */
export const roundEnded = sql`(${dockRounds.finishedAt} is not null or ${stale})`;

/** Il giro aperto del porto, se c'è e non è scaduto. */
export async function openRound(tx: Tx | typeof db, marinaId: string) {
  const [round] = await tx
    .select()
    .from(dockRounds)
    .where(and(eq(dockRounds.marinaId, marinaId), isNull(dockRounds.finishedAt), fresh))
    .limit(1);
  return round ?? null;
}

/** Chiude i giri scaduti: l'ora di fine è l'ultimo controllo (o l'inizio, se non ne ha). */
export async function closeStaleRounds(tx: Tx, marinaId: string) {
  await tx
    .update(dockRounds)
    .set({
      finishedAt: sql`coalesce((select max(c.checked_at) from dock_round_checks c where c.round_id = "dock_rounds"."id"), "dock_rounds"."created_at")`,
    })
    .where(and(eq(dockRounds.marinaId, marinaId), isNull(dockRounds.finishedAt), stale));
}

/** Comincia un giro di controllo; se ce n'è già uno aperto (anche di un collega) si continua quello. */
export async function startRound(tx: Tx, actor: Actor): Promise<string> {
  await closeStaleRounds(tx, actor.marinaId);
  const current = await openRound(tx, actor.marinaId);
  if (current) return current.id;
  const [{ n }] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(berths)
    .where(and(eq(berths.marinaId, actor.marinaId), eq(berths.status, "attivo")));
  const [round] = await tx
    .insert(dockRounds)
    .values({ marinaId: actor.marinaId, startedBy: actor.userId, berthCount: n })
    .onConflictDoNothing()
    .returning({ id: dockRounds.id });
  if (round) return round.id;
  // Un collega l'ha appena aperto.
  const again = await openRound(tx, actor.marinaId);
  if (!again) throw new DomainError("Non riesco a cominciare il giro. Riprova.");
  return again.id;
}

async function roundOf(tx: Tx, actor: Actor, roundId: string) {
  const [round] = await tx
    .select()
    .from(dockRounds)
    .where(and(eq(dockRounds.id, roundId), eq(dockRounds.marinaId, actor.marinaId)))
    .limit(1);
  if (!round) throw new DomainError("Giro non trovato.");
  if (round.finishedAt) throw new DomainError("Questo giro è già terminato.");
  if (round.startedAt.getTime() < Date.now() - ROUND_MAX_HOURS * 3_600_000) {
    throw new DomainError(`Questo giro è cominciato più di ${ROUND_MAX_HOURS} ore fa ed è chiuso. Comincia un giro nuovo.`);
  }
  return round;
}

/**
 * Segna un posto nel giro: «ok» o «problema». Con «problema» nasce una segnalazione sul posto (e sulla barca, se c'è), con la foto
 * se scattata. Ricontrollare un posto cambia l'esito; una segnalazione già nata resta.
 */
export async function checkBerth(
  tx: Tx,
  actor: Actor,
  roundId: string,
  berthId: string,
  result: "ok" | "problema",
  problem: { title: string; description: string | null; boatId: string | null; photo: TaskPhoto | null } | null = null,
) {
  await roundOf(tx, actor, roundId);
  const [berth] = await tx
    .select({ id: berths.id, code: berths.code })
    .from(berths)
    .where(and(eq(berths.id, berthId), eq(berths.marinaId, actor.marinaId)))
    .limit(1);
  if (!berth) throw new DomainError("Posto barca non trovato.");
  let taskId: string | null = null;
  if (result === "problema") {
    if (!problem?.title) throw new DomainError("Scrivi cosa non va.", "title");
    taskId = await createTaskRecord(
      tx,
      actor,
      { title: problem.title, kind: "segnalazione", priority: "normale", berthId, boatId: problem.boatId, description: problem.description },
      problem.photo,
    );
  }
  await tx
    .insert(dockRoundChecks)
    .values({ roundId, marinaId: actor.marinaId, berthId, result, taskId, checkedBy: actor.userId })
    .onConflictDoUpdate({
      target: [dockRoundChecks.roundId, dockRoundChecks.berthId],
      set: { result, taskId: taskId ?? sql`${dockRoundChecks.taskId}`, checkedBy: actor.userId, checkedAt: new Date() },
    });
  return { code: berth.code, taskId };
}

/** Chiude il giro: i posti non controllati restano tali (il riepilogo li conta). */
export async function finishRound(tx: Tx, actor: Actor, roundId: string) {
  await roundOf(tx, actor, roundId);
  await tx.update(dockRounds).set({ finishedAt: new Date(), finishedBy: actor.userId }).where(eq(dockRounds.id, roundId));
}
