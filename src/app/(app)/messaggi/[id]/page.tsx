import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Phone } from "@/components/icons";
import { page } from "@/components/page";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { EVERYONE, requireMarina } from "@/lib/context";
import { formatDateTime } from "@/lib/dates";
import { MESSAGE_KIND_LABEL, MESSAGE_KIND_TONE } from "@/lib/labels";
import { uuidOrNull } from "@/lib/params";
import { inPortOwnerIds, messageWithRecipients, seesOnlyInPort } from "@/server/messages";

export const metadata: Metadata = { title: "Messaggio" };

export default page(async function MessagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ inviato?: string }>;
}) {
  const ctx = await requireMarina(EVERYONE);
  const id = uuidOrNull((await params).id);
  if (!id) notFound();
  // L'operatore di banchina vede tra i destinatari solo i clienti con la barca in porto.
  const dockOnly = seesOnlyInPort(ctx.role);
  const data = await messageWithRecipients(ctx.marinaId, id, dockOnly ? await inPortOwnerIds(ctx.marinaId) : undefined);
  if (!data) notFound();
  const { message: m, senderName, recipients } = data;
  const justSent = (await searchParams).inviato === "1";
  const read = recipients.filter((r) => r.readAt).length;
  const withApp = recipients.filter((r) => r.hasApp).length;

  return (
    <>
      <PageHeader title={m.title} back={{ href: "/messaggi", label: "Messaggi" }} description={`${m.audience} · ${formatDateTime(m.createdAt)}${senderName ? ` · ${senderName}` : ""}`} />
      {justSent && (
        <div className="mb-5">
          <Notice tone="ok">
            Messaggio inviato a {recipients.length} {recipients.length === 1 ? "cliente" : "clienti"}
            {withApp < recipients.length ? `: ${withApp} con l'app attiva, gli altri lo vedranno quando attiveranno l'accesso.` : "."}
          </Notice>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title={<Badge tone={MESSAGE_KIND_TONE[m.kind]}>{MESSAGE_KIND_LABEL[m.kind]}</Badge>}>
          <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink">{m.body}</p>
          {m.hasPhoto && (
            <a href={`/messaggi/${m.id}/foto`} target="_blank" rel="noreferrer" className="mt-4 block">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto del messaggio servita dall'app */}
              <img src={`/messaggi/${m.id}/foto`} alt={`Foto: ${m.title}`} className="max-h-96 w-full rounded-md border border-line object-contain" />
            </a>
          )}
        </Card>
        <Card title={dockOnly ? `In porto: letto da ${read} su ${recipients.length}` : `Letto da ${read} su ${recipients.length}`} flush>
          {dockOnly && recipients.length === 0 && <p className="px-4 py-3 text-sm text-muted">Nessuno dei destinatari è in porto adesso.</p>}
          <ul className="divide-y divide-line-soft">
            {recipients.map((r) => (
              <li key={r.ownerId} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{r.ownerName}</p>
                  <p className="text-xs text-muted">
                    {r.readAt ? `Letto ${formatDateTime(r.readAt)}${r.readerName ? ` da ${r.readerName}` : ""}` : r.hasApp ? "Non ancora letto" : "Senza app"}
                  </p>
                </div>
                {!r.readAt && m.kind === "urgente" && r.phone && (
                  <a href={`tel:${r.phone.replace(/\s/g, "")}`} className="btn btn-secondary btn-sm shrink-0">
                    <Phone size={14} aria-hidden="true" />
                    Chiama
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
});
