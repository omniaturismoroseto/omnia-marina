"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { berths, tasks } from "@/db/schema";
import { requireMarina } from "@/lib/context";
import { f, fail, formId, parseForm, type FormState } from "@/lib/forms";
import { recordMovement, undoMovement } from "./contracts";
import { audit } from "@/lib/audit";
import { toFormState } from "./errors";
import { checkBerth, createTaskRecord, finishRound, startRound } from "./dock-rounds";
import { photoFromForm } from "./task-photos";
import { notifyNewTask, notifyTaskClosed } from "./task-notify";
import { parseTarget } from "@/lib/task-assignee";
import { boatInPort } from "./dock";

const movementSchema = z.object({
  contractId: f.id(),
  kind: f.choice(["arrivo", "partenza", "uscita", "rientro"]),
  note: f.optText(),
  arrivedOn: f.optDate(),
});

// Arrivo, partenza, uscita in mare o rientro di una barca. Lo possono registrare tutti i ruoli.
export async function registerMovement(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina();
  const parsed = parseForm(movementSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    await db.transaction((tx) =>
      recordMovement(tx, { marinaId: ctx.marinaId, userId: ctx.user.id }, parsed.data.contractId, parsed.data.kind, parsed.data.note, parsed.data.arrivedOn),
    );
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

// «Annulla» un movimento appena registrato (entro pochi minuti). Lo possono fare tutti i ruoli.
export async function undoMovementAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina();
  const movementId = formId(formData, "movementId");
  if (!movementId) return fail("Movimento non trovato.");
  try {
    await db.transaction(async (tx) => {
      const undone = await undoMovement(tx, { marinaId: ctx.marinaId, userId: ctx.user.id }, movementId);
      await audit(ctx, "annullamento movimento", "contratto", undone.contractId, `Annullato: ${undone.kind}`, tx);
    });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

const taskSchema = z.object({
  title: f.text("Scrivi di cosa si tratta"),
  kind: f.choice(["assistenza", "manutenzione", "segnalazione", "servizio", "lavoro"]),
  priority: f.choice(["bassa", "normale", "alta"]),
  berthId: f.optId(),
  boatId: f.optId(),
  description: f.optText(),
});

export async function createTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina();
  const parsed = parseForm(taskSchema, formData);
  if (!parsed.ok) return parsed.state;
  const target = parseTarget(String(formData.get("target") ?? ""));
  if (!target) return fail("Scegli a chi va.", { target: "Scegli a chi va" });
  // L'operatore di banchina indica solo barche in porto.
  if (ctx.role === "banchina" && parsed.data.boatId && !(await boatInPort(ctx.marinaId, parsed.data.boatId))) {
    return fail("Puoi indicare solo una barca in porto.", { boatId: "Scegli una barca in porto" });
  }
  const photo = await photoFromForm(formData);
  if (!photo.ok) return fail(photo.message, { photo: photo.message });
  let taskId: string;
  try {
    taskId = await db.transaction((tx) => createTaskRecord(tx, { marinaId: ctx.marinaId, userId: ctx.user.id }, parsed.data, photo.photo, target));
  } catch (err) {
    return toFormState(err);
  }
  // La segnalazione è salvata: un problema con le notifiche non la fa risultare non registrata.
  try {
    const [berth] = parsed.data.berthId ? await db.select({ code: berths.code }).from(berths).where(eq(berths.id, parsed.data.berthId)).limit(1) : [];
    await notifyNewTask(ctx.marinaId, ctx.user.id, { id: taskId, ...parsed.data, berthCode: berth?.code }, target);
  } catch (err) {
    console.error("Notifica della segnalazione non inviata", err);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Segnalazione registrata." };
}

// Giro di controllo: comincia (o riprende quello aperto) e porta alla pagina del giro.
export async function startRoundAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const ctx = await requireMarina();
  try {
    await db.transaction((tx) => startRound(tx, { marinaId: ctx.marinaId, userId: ctx.user.id }));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/banchina", "layout");
  redirect("/banchina/giro");
}

const checkSchema = z.object({
  roundId: f.id(),
  berthId: f.id(),
  result: f.choice(["ok", "problema"]),
  title: f.optText(),
  description: f.optText(),
  boatId: f.optId(),
});

// Un posto del giro: «A posto» o «Problema» (che crea la segnalazione, con la foto se c'è).
export async function checkBerthAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina();
  const parsed = parseForm(checkSchema, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  if (d.result === "problema" && !d.title) return fail("Controlla i campi evidenziati.", { title: "Scrivi cosa non va" });
  const photo = await photoFromForm(formData);
  if (!photo.ok) return fail(photo.message, { photo: photo.message });
  try {
    await db.transaction((tx) =>
      checkBerth(
        tx,
        { marinaId: ctx.marinaId, userId: ctx.user.id },
        d.roundId,
        d.berthId,
        d.result,
        d.result === "problema" ? { title: d.title!, description: d.description, boatId: d.boatId, photo: photo.photo } : null,
      ),
    );
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/banchina", "layout");
  return { ok: true };
}

export async function finishRoundAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina();
  const roundId = formId(formData, "roundId");
  if (!roundId) return fail("Giro non trovato.");
  try {
    await db.transaction((tx) => finishRound(tx, { marinaId: ctx.marinaId, userId: ctx.user.id }, roundId));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/banchina", "layout");
  redirect(`/banchina/giro?fatto=${roundId}`);
}

const taskStatusSchema = z.object({
  taskId: f.id(),
  status: f.choice(["aperta", "in_corso", "chiusa"]),
  resolution: f.optText(),
});

export async function setTaskStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina();
  const parsed = parseForm(taskStatusSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { taskId, status, resolution } = parsed.data;
  const closed = status === "chiusa";
  const updated = await db
    .update(tasks)
    .set({ status, closedAt: closed ? new Date() : null, closedBy: closed ? ctx.user.id : null, resolution: closed ? resolution : null })
    .where(and(eq(tasks.id, taskId), eq(tasks.marinaId, ctx.marinaId)))
    .returning({ id: tasks.id });
  if (updated.length === 0) return fail("Segnalazione non trovata.");
  if (closed) await notifyTaskClosed(ctx.marinaId, taskId, ctx.user.id).catch((err) => console.error("Notifica di chiusura non inviata", err));
  revalidatePath("/", "layout");
  return { ok: true };
}
