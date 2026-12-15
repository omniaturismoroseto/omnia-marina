import type { Role } from "@/db/schema";

/** A chi va una segnalazione: un ruolo del porto, una persona, o tutti (entrambi vuoti). */
export type TaskTarget = { role: Role | null; userId: string | null };

export const EVERYONE_TARGET: TaskTarget = { role: null, userId: null };

/** Ruoli che si possono scegliere come destinatari, con il nome al plurale. */
export const TARGET_ROLE_LABEL: Record<Role, string> = {
  banchina: "Operatori di banchina",
  ufficio: "Ufficio",
  admin: "Direzione",
};

const ROLES: Role[] = ["banchina", "ufficio", "admin"];

/** Valore del campo «A chi» del modulo: «tutti», «ruolo:banchina», «persona:<id>». */
export function targetValue(t: TaskTarget): string {
  if (t.userId) return `persona:${t.userId}`;
  if (t.role) return `ruolo:${t.role}`;
  return "tutti";
}

/** Legge il campo «A chi»; null se il valore non è valido. L'identificativo della persona va poi verificato contro il porto. */
export function parseTarget(value: string): TaskTarget | null {
  if (value === "" || value === "tutti") return EVERYONE_TARGET;
  const [kind, rest] = [value.slice(0, value.indexOf(":")), value.slice(value.indexOf(":") + 1)];
  if (kind === "ruolo" && (ROLES as string[]).includes(rest)) return { role: rest as Role, userId: null };
  if (kind === "persona" && /^[0-9a-f-]{36}$/i.test(rest)) return { role: null, userId: rest.toLowerCase() };
  return null;
}

/** La segnalazione riguarda questa persona: è per tutti, per il suo ruolo, per lei, oppure l'ha scritta lei. */
export function isForMe(task: { assigneeRole: Role | null; assigneeId: string | null; createdBy: string | null }, me: { userId: string; role: Role }): boolean {
  if (!task.assigneeRole && !task.assigneeId) return true;
  return task.assigneeRole === me.role || task.assigneeId === me.userId || task.createdBy === me.userId;
}

/** Notifica al personale: sempre per le urgenti, e per quelle indirizzate a un ruolo o a una persona. Quelle per tutti e non urgenti no. */
export function notifiesOnCreate(priority: "bassa" | "normale" | "alta", target: TaskTarget): boolean {
  return priority === "alta" || Boolean(target.role || target.userId);
}

/** Chi riceve la notifica tra le persone del porto (escluso chi l'ha scritta). */
export function notifiedUsers(members: { userId: string; role: Role }[], target: TaskTarget, authorId: string): string[] {
  const picked = members.filter((m) => (target.userId ? m.userId === target.userId : target.role ? m.role === target.role : true));
  return [...new Set(picked.map((m) => m.userId))].filter((id) => id !== authorId);
}

/** Nome del destinatario per l'elenco («Per: …»); null se è per tutti. */
export function targetLabel(t: TaskTarget & { userName?: string | null }): string | null {
  if (t.userId) return t.userName ?? "una persona";
  if (t.role) return TARGET_ROLE_LABEL[t.role];
  return null;
}
