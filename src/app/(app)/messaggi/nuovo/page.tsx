import type { Metadata } from "next";
import { and, asc, eq, isNull } from "drizzle-orm";
import { page } from "@/components/page";
import { Card, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { owners, piers } from "@/db/schema";
import { EVERYONE, requireMarina } from "@/lib/context";
import { uuidOrNull } from "@/lib/params";
import { canSendTo, inPortOwnerIds, seesOnlyInPort } from "@/server/messages";
import { MessageForm } from "../message-form";

export const metadata: Metadata = { title: "Nuovo messaggio" };

const ALL = ["tutti", "pontile", "tipo", "in_porto", "cliente"] as const;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default page(async function NewMessagePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireMarina(EVERYONE);
  const sp = await searchParams;
  // L'operatore di banchina sceglie solo tra i clienti con la barca in porto.
  const dockOnly = seesOnlyInPort(ctx.role);
  const [pierRows, ownerRows, inPort] = await Promise.all([
    db.select({ id: piers.id, name: piers.name }).from(piers).where(eq(piers.marinaId, ctx.marinaId)).orderBy(asc(piers.sortOrder), asc(piers.code)),
    db
      .select({ id: owners.id, name: owners.displayName })
      .from(owners)
      .where(and(eq(owners.marinaId, ctx.marinaId), isNull(owners.anonymizedAt)))
      .orderBy(asc(owners.displayName)),
    dockOnly ? inPortOwnerIds(ctx.marinaId) : null,
  ]);
  const ownerList = inPort ? ownerRows.filter((o) => inPort.includes(o.id)) : ownerRows;
  const ownerId = one(sp.cliente);
  // Dalla scheda del posto sulla mappa (?da=mappa&posto=) «Indietro» torna lì.
  const mapBerth = one(sp.da) === "mappa" ? uuidOrNull(one(sp.posto)) : null;
  const backTo = mapBerth ? { href: `/mappa?posto=${mapBerth}`, label: "Mappa" } : { href: "/messaggi", label: "Messaggi" };
  return (
    <>
      <PageHeader help="messaggi" title="Nuovo messaggio" back={backTo} />
      <Card className="max-w-2xl">
        <MessageForm
          audiences={ALL.filter((a) => canSendTo(ctx.role, a))}
          piers={pierRows.map((p) => ({ value: p.id, label: p.name }))}
          owners={ownerList.map((o) => ({ value: o.id, label: o.name }))}
          dockOnly={dockOnly}
          defaults={{
            audienceType: ownerId ? "cliente" : one(sp.a),
            ownerId,
            kind: one(sp.tipo),
            title: one(sp.titolo),
            body: one(sp.testo),
            windAlert: one(sp.allerta) === "1",
          }}
        />
      </Card>
    </>
  );
});
