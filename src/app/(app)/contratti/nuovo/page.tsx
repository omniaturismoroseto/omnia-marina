import type { Metadata } from "next";
import { and, asc, eq, sql } from "drizzle-orm";
import { page } from "@/components/page";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { berths, boats, marinas, owners, piers } from "@/db/schema";
import { OFFICE, requireMarina } from "@/lib/context";
import { isValidISODate, todayRome } from "@/lib/dates";
import { formatDimensions } from "@/lib/format";
import { one, uuidOrNull, type SearchParams } from "@/lib/params";
import { listsWithExtras } from "@/server/list-extras";
import { loadPlanMap } from "@/server/plan-map";
import { ContractForm } from "../contract-form";

export const metadata: Metadata = { title: "Nuovo contratto" };

export default page(async function NewContractPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireMarina(OFFICE);
  const sp = await searchParams;
  const today = todayRome();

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

  // Il modulo può arrivare già compilato dalla mappa (posto, data), dalla scheda cliente o dalla scheda barca.
  const boatParam = uuidOrNull(sp.barca);
  const boat = boatList.find((b) => b.id === boatParam);
  const ownerId = boat?.ownerId ?? uuidOrNull(sp.cliente) ?? "";
  const ownerBoats = boatList.filter((b) => b.ownerId === ownerId);
  const startDate = isValidISODate(one(sp.dal)) ? one(sp.dal) : today;
  // Posto arrivato dalla mappa: si verifica che sia del porto e se ne mostra subito codice e pontile.
  const berthParam = uuidOrNull(sp.posto);
  const [chosenBerth] = berthParam
    ? await db
        .select({ id: berths.id, code: berths.code, pierName: piers.name, lengthCm: berths.lengthCm, beamCm: berths.beamCm })
        .from(berths)
        .innerJoin(piers, eq(piers.id, berths.pierId))
        .where(and(eq(berths.id, berthParam), eq(berths.marinaId, ctx.marinaId)))
        .limit(1)
    : [];
  const berthId = chosenBerth?.id ?? "";
  // «Indietro» e «Annulla» tornano da dove si è partiti: scheda della barca, del cliente, mappa o elenco dei contratti.
  const fromOwner = ownerList.find((o) => o.id === ownerId);
  const back = boat
    ? { href: `/barche/${boat.id}`, label: boat.name }
    : fromOwner && uuidOrNull(sp.cliente)
      ? { href: `/clienti/${fromOwner.id}`, label: fromOwner.name }
      : chosenBerth
        ? { href: `/mappa?posto=${chosenBerth.id}`, label: "Mappa" }
        : { href: "/contratti", label: "Contratti" };

  // Schema del porto per «Scegli dalla mappa».
  const [map, priceLists] = await Promise.all([loadPlanMap(ctx.marinaId), listsWithExtras(ctx.marinaId)]);

  return (
    <>
      <PageHeader help="contratti" title="Nuovo contratto" description="Assegna un posto barca a un cliente per un periodo, con importo e scadenze di pagamento." back={back} />
      {ownerList.length === 0 ? (
        <div className="card">
          <EmptyState
            title="Serve prima un cliente"
            description="Inserisci il cliente e la sua barca, poi torna qui per creare il contratto."
            action={<ButtonLink href="/clienti/nuovo" variant="primary">Nuovo cliente</ButtonLink>}
          />
        </div>
      ) : (
        <ContractForm
          owners={ownerList}
          boats={boatList.map((b) => ({ id: b.id, ownerId: b.ownerId, name: b.name, size: formatDimensions(b.lengthCm, b.beamCm) }))}
          today={today}
          defaultVatRate={marina.vat}
          fees={{ gestione: marina.serviceFee, rifiuti: marina.wasteFee }}
          map={map}
          priceLists={priceLists}
          initial={{
            ownerId: ownerList.some((o) => o.id === ownerId) ? ownerId : "",
            boatId: boat?.id ?? (ownerBoats.length === 1 ? ownerBoats[0].id : ""),
            berthId,
            berthLabel: chosenBerth ? `${chosenBerth.code} · ${chosenBerth.pierName} · ${formatDimensions(chosenBerth.lengthCm, chosenBerth.beamCm)}` : undefined,
            startDate,
            type: berthId ? "transito" : "annuale",
          }}
          cancelHref={back.href}
        />
      )}
    </>
  );
});
