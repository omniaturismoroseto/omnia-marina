import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { taskPhotos } from "@/db/schema";
import { requireMarina } from "@/lib/context";
import { uuidOrNull } from "@/lib/params";

// Foto di una segnalazione: la vedono tutti i ruoli del porto, solo per le segnalazioni del loro porto.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireMarina();
  const id = uuidOrNull((await params).id);
  if (!id) return new Response("Foto non trovata", { status: 404 });
  const [photo] = await db
    .select({ mime: taskPhotos.mime, data: taskPhotos.data })
    .from(taskPhotos)
    .where(and(eq(taskPhotos.taskId, id), eq(taskPhotos.marinaId, ctx.marinaId)))
    .limit(1);
  if (!photo) return new Response("Foto non trovata", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
