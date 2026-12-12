import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq, sql } from "drizzle-orm";
import { page } from "@/components/page";
import { Notice, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { boats, contracts, marinas, owners } from "@/db/schema";
import { OFFICE, requireMarina } from "@/lib/context";
import { todayRome } from "@/lib/dates";
import { formatDimensions } from "@/lib/format";
import { uuidOrNull } from "@/lib/params";
import { loadPlanMap } from "@/server/plan-map";
import { ContractForm } from "../../contract-form";

export const metadata: Metadata = { title: "Modifica contratto" };

// Modifica di un contratto in bozza o attivo: stesso modulo del nuovo contratto, già compilato. Un contratto attivo modificato
// prende un numero nuovo che sostituisce il precedente (updateActiveContract) e va ristampato.
export default page(async function EditDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireMarina(OFFICE);
  const id = uuidOrNull((await params).id);
  if (!id) notFound();

  const [c] = await db
    .select()
    .from(contracts)
    .where(and(eq(contracts.id, id), eq(contracts.marinaId, ctx.marinaId)))
    .limit(1);
  if (!c) notFound();
  // Si modificano bozze e contratti attivi; conclusi e annullati no.
  if (c.status !== "bozza" && c.status !== "attivo") redirect(`/contratti/${id}`);
  const active = c.status === "attivo";

  const [ownerList, boatList, [marina]] = await Promise.all([
    db
      .select({ id: owners.id, name: owners.displayName })
      .from(owners)
      .where(and(eq(owners.marinaId, ctx.marinaId), sql`${owners.anonymizedAt} is null`))
      .orderBy(asc(owners.displayName)),
    db
      .select({ id: boats.id, ownerId: boats.ownerId, name: boats.name, lengthCm: boats.lengthCm, beamCm: boats.beamCm })
      .from(boats)
      .where(eq(boats.marinaId, ctx.marinaId))
      .orderBy(asc(boats.name)),
    db.select({ vat: marinas.defaultVatRate, serviceFee: marinas.serviceFeeCents, wasteFee: marinas.wasteFeeCents }).from(marinas).where(eq(marinas.id, ctx.marinaId)),
  ]);

  // Schema del porto per «Scegli dalla mappa».
  const map = await loadPlanMap(ctx.marinaId);

  return (
    <>
      <PageHeader
        title={active ? `Modifica contratto ${c.number}` : "Modifica bozza"}
        description={
          active
            ? "Cliente, barca, periodo, posto e importo. Posti auto, cauzioni e altre voci si cambiano dalla scheda del contratto."
            : "Cliente, barca, periodo, posto e importo. Posti auto, cauzioni e altre voci si cambiano dalla scheda del contratto; rate e scadenze si scelgono all'attivazione."
        }
        back={{ href: `/contratti/${id}`, label: "Scheda del contratto" }}
      />
      {active && (
        <div className="mb-5">
          <Notice tone="warn">
            Il contratto <strong>{c.number}</strong> è attivo: salvando le modifiche prende un <strong>numero nuovo</strong> che sostituisce il
            precedente. Andrà ristampato e fatto firmare di nuovo. Le rate non ancora incassate si adeguano al nuovo importo; quelle già
            incassate restano come sono.
          </Notice>
        </div>
      )}
      <ContractForm
        owners={ownerList}
        boats={boatList.map((b) => ({ id: b.id, ownerId: b.ownerId, name: b.name, size: formatDimensions(b.lengthCm, b.beamCm) }))}
        today={todayRome()}
        defaultVatRate={marina.vat}
        fees={{ gestione: marina.serviceFee, rifiuti: marina.wasteFee }}
        map={map}
        initial={{ ownerId: c.ownerId, boatId: c.boatId, berthId: c.berthId ?? "", startDate: c.startDate, type: c.type }}
        draft={{ contractId: c.id, endDate: c.endDate, amountCents: c.amountCents, vatRate: c.vatRate, signedOn: active ? null : c.signedOn, notes: c.notes, active }}
      />
    </>
  );
});
