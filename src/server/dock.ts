import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { berths, boats, charges, contracts, movements, owners, payments, pierSections, piers, tasks, users, type Role } from "@/db/schema";
import { visibleUser } from "@/lib/account-manager";
import { byBerthCode } from "@/server/berth-order";
import { UNDO_MINUTES } from "@/lib/movement-undo";

// Incassato per addebito, da unire alle query sugli addebiti.
export const paidByCharge = db
  .select({ chargeId: payments.chargeId, paid: sql<number>`sum(${payments.amountCents})::int`.as("paid") })
  .from(payments)
  .groupBy(payments.chargeId)
  .as("paid_by_charge");

export interface DockRow {
  contractId: string;
  number: string | null;
  type: "annuale" | "stagionale" | "mensile" | "transito";
  presence: "atteso" | "in_porto" | "fuori" | "partito";
  startDate: string;
  endDate: string;
  notes: string | null;
  boatId: string;
  boatName: string;
  registration: string | null;
  boatType: string;
  lengthCm: number;
  beamCm: number;
  draftCm: number | null;
  ownerName: string;
  ownerPhone: string | null;
  berthCode: string | null;
  berthId: string | null;
  unitId: string | null;
  unitName: string | null;
  // Darsena del posto e, se c'è, la sua banchina o il suo pontile: per il filtro a due livelli di «In porto».
  darsenaId: string | null;
  darsenaName: string | null;
  sectionId: string | null;
  sectionName: string | null;
  dueCents: number;
}

// Contratti che interessano la banchina oggi: barche attese e barche presenti (in porto o fuori).
export async function getDockRows(marinaId: string, today: string): Promise<DockRow[]> {
  const due = db
    .select({
      contractId: charges.contractId,
      due: sql<number>`sum(${charges.grossCents} - coalesce(${paidByCharge.paid}, 0))::int`.as("due"),
    })
    .from(charges)
    .leftJoin(paidByCharge, eq(paidByCharge.chargeId, charges.id))
    .where(and(eq(charges.marinaId, marinaId), sql`${charges.cancelledAt} is null`, lte(charges.dueDate, today)))
    .groupBy(charges.contractId)
    .as("due_by_contract");

  return db
    .select({
      contractId: contracts.id,
      number: contracts.number,
      type: contracts.type,
      presence: contracts.presence,
      startDate: contracts.startDate,
      endDate: contracts.endDate,
      notes: contracts.notes,
      boatId: boats.id,
      boatName: boats.name,
      registration: boats.registration,
      boatType: boats.type,
      lengthCm: boats.lengthCm,
      beamCm: boats.beamCm,
      draftCm: boats.draftCm,
      ownerName: owners.displayName,
      ownerPhone: owners.phone,
      berthCode: berths.code,
      berthId: berths.id,
      // Banchina o pontile del posto (o, senza strutture, la darsena): per il filtro dell'elenco «In porto».
      unitId: sql<string | null>`coalesce(${pierSections.id}, ${piers.id})`,
      unitName: sql<string | null>`coalesce(${pierSections.label}, ${piers.name})`,
      darsenaId: piers.id,
      darsenaName: piers.name,
      sectionId: pierSections.id,
      sectionName: pierSections.label,
      dueCents: sql<number>`coalesce(${due.due}, 0)::int`,
    })
    .from(contracts)
    .innerJoin(boats, eq(boats.id, contracts.boatId))
    .innerJoin(owners, eq(owners.id, contracts.ownerId))
    .leftJoin(berths, eq(berths.id, contracts.berthId))
    .leftJoin(pierSections, eq(pierSections.id, berths.sectionId))
    .leftJoin(piers, eq(piers.id, berths.pierId))
    .leftJoin(due, eq(due.contractId, contracts.id))
    .where(
      and(
        eq(contracts.marinaId, marinaId),
        eq(contracts.status, "attivo"),
        or(and(eq(contracts.presence, "atteso"), lte(contracts.startDate, today)), inArray(contracts.presence, ["in_porto", "fuori"])),
      ),
    )
    .orderBy(...byBerthCode, asc(boats.name));
}

/** Barche con un contratto attivo che comincia più avanti: per la ricerca della banchina («Arriva il …»). */
export async function getUpcomingRows(marinaId: string, today: string) {
  return db
    .select({
      contractId: contracts.id,
      startDate: contracts.startDate,
      boatId: boats.id,
      boatName: boats.name,
      registration: boats.registration,
      lengthCm: boats.lengthCm,
      beamCm: boats.beamCm,
      ownerName: owners.displayName,
      ownerPhone: owners.phone,
      berthId: berths.id,
      berthCode: berths.code,
    })
    .from(contracts)
    .innerJoin(boats, eq(boats.id, contracts.boatId))
    .innerJoin(owners, eq(owners.id, contracts.ownerId))
    .leftJoin(berths, eq(berths.id, contracts.berthId))
    .where(and(eq(contracts.marinaId, marinaId), eq(contracts.status, "attivo"), eq(contracts.presence, "atteso"), gt(contracts.startDate, today)))
    .orderBy(asc(contracts.startDate), asc(boats.name));
}

/**
 * L'operatore di banchina vede solo le barche con il posto (contratto attivo in corso, o barca ancora in porto o fuori) o con un
 * contratto attivo che comincia più avanti: non le vecchie barche né quelle senza posto.
 */
export async function dockCanSeeBoat(marinaId: string, boatId: string, today: string): Promise<boolean> {
  const [row] = await db
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      and(
        eq(contracts.marinaId, marinaId),
        eq(contracts.boatId, boatId),
        eq(contracts.status, "attivo"),
        // Attese (anche in ritardo), in porto o fuori, o con il periodo non ancora finito: come gli elenchi della pagina Banchina.
        or(gte(contracts.endDate, today), inArray(contracts.presence, ["atteso", "in_porto", "fuori"])),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function getOpenTasks(marinaId: string) {
  return db
    .select({
      id: tasks.id,
      kind: tasks.kind,
      priority: tasks.priority,
      status: tasks.status,
      title: tasks.title,
      hasPhoto: tasks.hasPhoto,
      description: tasks.description,
      createdAt: tasks.createdAt,
      berthCode: berths.code,
      boatName: boats.name,
      createdByName: users.name,
      createdBy: tasks.createdBy,
      assigneeRole: tasks.assigneeRole,
      assigneeId: tasks.assigneeId,
      assigneeName: sql<string | null>`(select u.name from users u where u.id = ${tasks.assigneeId})`,
    })
    .from(tasks)
    .leftJoin(berths, eq(berths.id, tasks.berthId))
    .leftJoin(boats, eq(boats.id, tasks.boatId))
    .leftJoin(users, and(eq(users.id, tasks.createdBy), visibleUser()))
    .where(and(eq(tasks.marinaId, marinaId), ne(tasks.status, "chiusa")))
    .orderBy(sql`case ${tasks.priority} when 'alta' then 0 when 'normale' then 1 else 2 end`, desc(tasks.createdAt));
}

export async function getRecentMovements(marinaId: string, since: Date, limit = 30) {
  return db
    .select({
      id: movements.id,
      kind: movements.kind,
      at: movements.at,
      note: movements.note,
      boatId: boats.id,
      boatName: boats.name,
      berthCode: berths.code,
      userName: users.name,
    })
    .from(movements)
    .innerJoin(boats, eq(boats.id, movements.boatId))
    .leftJoin(berths, eq(berths.id, movements.berthId))
    .leftJoin(users, and(eq(users.id, movements.userId), visibleUser()))
    .where(and(eq(movements.marinaId, marinaId), gte(movements.at, since)))
    .orderBy(desc(movements.at))
    .limit(limit);
}

/**
 * Movimenti ancora annullabili (registrati negli ultimi `UNDO_MINUTES` minuti), uno per contratto: l'ultimo. In cima alla pagina
 * Banchina con «Annulla».
 */
export async function getUndoableMovements(marinaId: string, now = new Date()) {
  const since = new Date(now.getTime() - UNDO_MINUTES * 60_000);
  const rows = await db
    .select({
      id: movements.id,
      kind: movements.kind,
      contractId: movements.contractId,
      recordedAt: movements.recordedAt,
      boatName: boats.name,
      berthCode: berths.code,
      userName: users.name,
    })
    .from(movements)
    .innerJoin(boats, eq(boats.id, movements.boatId))
    .leftJoin(berths, eq(berths.id, movements.berthId))
    .leftJoin(users, and(eq(users.id, movements.userId), visibleUser()))
    .where(and(eq(movements.marinaId, marinaId), gte(movements.recordedAt, since), isNotNull(movements.prevPresence)))
    .orderBy(desc(movements.recordedAt));
  const seen = new Set<string | null>();
  return rows.filter((r) => {
    if (seen.has(r.contractId)) return false;
    seen.add(r.contractId);
    return true;
  });
}

/** Segnalazioni che riguardano la persona (come `isForMe`, in SQL): per tutti, per il suo ruolo, per lei o scritte da lei. */
export function tasksForUser(userId: string, role: Role) {
  return sql`((${tasks.assigneeRole} is null and ${tasks.assigneeId} is null) or ${tasks.assigneeRole} = ${role} or ${tasks.assigneeId} = ${userId} or ${tasks.createdBy} = ${userId})`;
}

/**
 * Barche per il campo «Barca» delle segnalazioni, con il posto se sono in porto adesso. `inPortOnly` (operatore di banchina):
 * solo le barche in porto; altrimenti tutte quelle del porto con il proprietario non anonimizzato.
 */
export async function taskBoatOptions(marinaId: string, inPortOnly: boolean) {
  const inPort = await db
    .select({ boatId: contracts.boatId, berthId: contracts.berthId, berthCode: berths.code })
    .from(contracts)
    .innerJoin(berths, eq(berths.id, contracts.berthId))
    .where(and(eq(contracts.marinaId, marinaId), eq(contracts.status, "attivo"), eq(contracts.presence, "in_porto")));
  const where = new Map(inPort.map((r) => [r.boatId, r]));
  const rows = await db
    .select({ id: boats.id, name: boats.name, ownerName: owners.displayName })
    .from(boats)
    .innerJoin(owners, eq(owners.id, boats.ownerId))
    .where(and(eq(boats.marinaId, marinaId), sql`${owners.anonymizedAt} is null`))
    .orderBy(asc(boats.name));
  return rows
    .filter((b) => !inPortOnly || where.has(b.id))
    .map((b) => ({ ...b, berthId: where.get(b.id)?.berthId ?? null, berthCode: where.get(b.id)?.berthCode ?? null }));
}

/** La barca ha un contratto attivo ed è in porto adesso. */
export async function boatInPort(marinaId: string, boatId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: contracts.id })
    .from(contracts)
    .where(and(eq(contracts.marinaId, marinaId), eq(contracts.boatId, boatId), eq(contracts.status, "attivo"), eq(contracts.presence, "in_porto")))
    .limit(1);
  return Boolean(row);
}
