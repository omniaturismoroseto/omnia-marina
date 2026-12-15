import "server-only";
import { and, eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { taskPhotos, tasks } from "@/db/schema";
import { checkBoatPhoto } from "@/lib/boat-photo";
import type { ImageInfo } from "@/lib/plan";

export type TaskPhoto = { bytes: Uint8Array; info: ImageInfo };

/**
 * Foto facoltativa di una segnalazione dal modulo (campo «photo», già ridotta nel browser). Stessi controlli della foto della barca:
 * JPEG o PNG riconosciuti dal contenuto, mai SVG. Niente file = null.
 */
export async function photoFromForm(formData: FormData): Promise<{ ok: true; photo: TaskPhoto | null } | { ok: false; message: string }> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: true, photo: null };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = checkBoatPhoto(bytes);
  if (!checked.ok) return { ok: false, message: checked.message };
  return { ok: true, photo: { bytes, info: checked.info } };
}

/** Salva la foto della segnalazione (del porto indicato). */
export async function saveTaskPhoto(tx: Tx, marinaId: string, taskId: string, photo: TaskPhoto) {
  const data = Buffer.from(photo.bytes);
  await tx
    .insert(taskPhotos)
    .values({ taskId, marinaId, mime: photo.info.mime, data })
    .onConflictDoUpdate({ target: taskPhotos.taskId, set: { mime: photo.info.mime, data } });
  await tx.update(tasks).set({ hasPhoto: true }).where(and(eq(tasks.id, taskId), eq(tasks.marinaId, marinaId)));
}
