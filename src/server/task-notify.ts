import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, tasks, users } from "@/db/schema";
import { visibleUser } from "@/lib/account-manager";
import { TASK_KIND_LABEL } from "@/lib/labels";
import { notifiedUsers, notifiesOnCreate, type TaskTarget } from "@/lib/task-assignee";
import { pushToStaff } from "./push";

/** Le persone del porto (senza l'account manager), per il campo «A chi» e per le notifiche. */
export async function marinaStaff(marinaId: string) {
  return db
    .select({ userId: users.id, name: users.name, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.marinaId, marinaId), visibleUser()))
    .orderBy(asc(users.name));
}

const short = (text: string) => (text.length > 180 ? `${text.slice(0, 177)}…` : text);

/** Nuova segnalazione: avvisa sul telefono chi la deve vedere (urgenti, o indirizzate a un ruolo o a una persona). */
export async function notifyNewTask(
  marinaId: string,
  authorId: string,
  task: { id: string; title: string; description: string | null; kind: keyof typeof TASK_KIND_LABEL; priority: "bassa" | "normale" | "alta"; berthCode?: string | null },
  target: TaskTarget,
): Promise<void> {
  if (!notifiesOnCreate(task.priority, target)) return;
  const to = notifiedUsers(await marinaStaff(marinaId), target, authorId);
  const where = task.berthCode ? ` · posto ${task.berthCode}` : "";
  await pushToStaff(marinaId, to, {
    title: `${task.priority === "alta" ? "⚠️ " : ""}${TASK_KIND_LABEL[task.kind]}: ${task.title}`,
    body: short(`${task.description ?? ""}${where}`.replace(/^ · /, "").trim() || "Apri Banchina per i dettagli."),
    url: "/banchina#segnalazioni",
    tag: `task-${task.id}`,
    urgent: task.priority === "alta",
  });
}

/** Segnalazione indirizzata chiusa da un altro: avvisa chi l'aveva scritta. */
export async function notifyTaskClosed(marinaId: string, taskId: string, closerId: string): Promise<void> {
  const [task] = await db
    .select({ title: tasks.title, createdBy: tasks.createdBy, role: tasks.assigneeRole, assignee: tasks.assigneeId, resolution: tasks.resolution })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.marinaId, marinaId)))
    .limit(1);
  if (!task?.createdBy || task.createdBy === closerId || (!task.role && !task.assignee)) return;
  const [closer] = await db
    .select({ name: users.name })
    .from(users)
    .where(and(eq(users.id, closerId), visibleUser())).limit(1);
  await pushToStaff(marinaId, [task.createdBy], {
    title: `Fatto: ${task.title}`,
    body: short(`${closer?.name ? `Chiusa da ${closer.name}` : "Chiusa"}${task.resolution ? ` · ${task.resolution}` : ""}`),
    url: "/banchina#segnalazioni",
    tag: `task-${taskId}`,
  });
}
