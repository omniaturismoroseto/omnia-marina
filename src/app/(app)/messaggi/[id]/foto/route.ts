import { and, eq, exists } from "drizzle-orm";
import { db } from "@/db";
import { messagePhotos, messageRecipients } from "@/db/schema";
import { requireMarina, requireOwner, requireUser } from "@/lib/context";
import { uuidOrNull } from "@/lib/params";

// Foto allegata a un messaggio: la vedono tutti i ruoli del porto e i diportisti a cui il messaggio è stato mandato.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = uuidOrNull((await params).id);
  if (!id) return new Response("Foto non trovata", { status: 404 });
  const user = await requireUser();
  const owner = user.activeOwnerAccessId || user.previewOwnerId ? await requireOwner() : null;
  const marinaId = owner ? owner.marinaId : (await requireMarina()).marinaId;
  const recipient = owner
    ? exists(
        db
          .select({ id: messageRecipients.id })
          .from(messageRecipients)
          .where(
            and(
              eq(messageRecipients.messageId, messagePhotos.messageId),
              eq(messageRecipients.ownerId, owner.ownerId),
              eq(messageRecipients.marinaId, marinaId),
            ),
          ),
      )
    : undefined;
  const [photo] = await db
    .select({ mime: messagePhotos.mime, data: messagePhotos.data })
    .from(messagePhotos)
    .where(and(eq(messagePhotos.messageId, id), eq(messagePhotos.marinaId, marinaId), recipient))
    .limit(1);
  if (!photo) return new Response("Foto non trovata", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
