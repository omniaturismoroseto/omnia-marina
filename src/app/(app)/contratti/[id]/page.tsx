import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { Pencil, Printer } from "@/components/icons";
import { MovementButtons } from "@/components/movement-buttons";
import { page } from "@/components/page";
import { ChargeStatusBadge, ContractStatusBadge, PresenceBadge } from "@/components/status";
import { Badge, ButtonLink, Card, Details, EmptyState, Notice, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { berths, boats, contractItems, contractReplacedNumbers, contracts, movements, owners, users } from "@/db/schema";
import { itemTitle, sortItems } from "@/lib/contract-items";
import { OFFICE, requireMarina } from "@/lib/context";
import { formatDate, formatDateTime, todayRome } from "@/lib/dates";
import { formatDimensions, formatMoney, splitVat } from "@/lib/format";
import { CONTRACT_TYPE_LABEL, MOVEMENT_LABEL } from "@/lib/labels";
import { one, uuidOrNull, type SearchParams } from "@/lib/params";
import { listCharges } from "@/server/charges";
import { extrasForDate } from "@/server/list-extras";
import { loadPlanMap } from "@/server/plan-map";
import { latestConsents } from "@/server/owners";
import {
  ActivateForm,
  ArrivalQuestion,
  AddContractItemForm,
  ContractMoreMenu,
  ContractNotes,
  RemoveContractItemButton,
  SignContractForm,
  SignedOnValue,
} from "./contract-forms";
import { draftDeletable } from "@/server/contracts";
import { visibleUser } from "@/lib/account-manager";

export const metadata: Metadata = { title: "Contratto" };

export default page(async function ContractPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const ctx = await requireMarina(OFFICE);
  const id = uuidOrNull((await params).id);
  if (!id) notFound();
  // Esito dell'ultima operazione, passato dall'azione: attivazione, ritorno in bozza, modifica della bozza.
  const sp = await searchParams;
  const activated = one(sp.attivato) === "1";
  const reopenedNumber = one(sp.riaperto);
  const gap = one(sp.buco) === "1";
  const edited = one(sp.modificato) === "1";
  // Contratto attivo modificato: numero sostituito, eventuale rimborso o addebito per la differenza.
  const replacedNumber = one(sp.sostituito);
  const refundCents = Number(one(sp.rimborso) ?? 0) || 0;
  const extraCents = Number(one(sp.adeguamento) ?? 0) || 0;
  // Da dove si è arrivati (scheda cliente, scheda barca, mappa): lì porta «indietro».
  const from = one(sp.da);

  const [row] = await db
    .select({ contract: contracts, ownerName: owners.displayName, boat: boats, berthCode: berths.code })
    .from(contracts)
    .innerJoin(owners, eq(owners.id, contracts.ownerId))
    .innerJoin(boats, eq(boats.id, contracts.boatId))
    .leftJoin(berths, eq(berths.id, contracts.berthId))
    .where(and(eq(contracts.id, id), eq(contracts.marinaId, ctx.marinaId)))
    .limit(1);
  if (!row) notFound();
  const { contract: c, boat } = row;
  const today = todayRome();

  const [chargeRows, moveRows, consents, itemRows, listExtras, planMap] = await Promise.all([
    listCharges(ctx.marinaId, today, { contractId: id }),
    db
      .select({ id: movements.id, kind: movements.kind, at: movements.at, note: movements.note, userName: users.name })
      .from(movements)
      .leftJoin(users, and(eq(users.id, movements.userId), visibleUser()))
      .where(eq(movements.contractId, id))
      .orderBy(desc(movements.at)),
    latestConsents(ctx.marinaId, c.ownerId),
    db.select().from(contractItems).where(and(eq(contractItems.contractId, id), eq(contractItems.marinaId, ctx.marinaId))),
    extrasForDate(ctx.marinaId, c.startDate),
    // Per scegliere il posto auto dalla mappa aggiungendo una voce (solo se il contratto è ancora aperto).
    c.status === "attivo" || c.status === "bozza" ? loadPlanMap(ctx.marinaId) : null,
  ]);
  const replacedNumbers = await db
    .select({ number: contractReplacedNumbers.number })
    .from(contractReplacedNumbers)
    .where(and(eq(contractReplacedNumbers.contractId, id), eq(contractReplacedNumbers.marinaId, ctx.marinaId)))
    .orderBy(asc(contractReplacedNumbers.createdAt));
  const items = sortItems(itemRows);
  const itemsTotal = items.reduce((sum, it) => sum + it.amountCents, 0);

  const { netCents, vatCents } = splitVat(c.amountCents, c.vatRate);
  const live = chargeRows.filter((ch) => ch.status !== "annullato");
  const billed = live.reduce((s, ch) => s + ch.grossCents, 0);
  const paid = live.reduce((s, ch) => s + ch.paidCents, 0);
  const privacyMissing = !consents.get(c.ownerId)?.informativa?.granted;
  const insuranceExpired = boat.insuranceExpiry !== null && boat.insuranceExpiry < today;
  const open = c.status === "attivo" || c.status === "bozza";
  // Una bozza senza addebiti né numeri sostituiti si elimina del tutto; le altre si annullano.
  const deletable = c.status === "bozza" && (await draftDeletable(db, ctx.marinaId, id));

  return (
    <>
      <PageHeader
        title={c.number ? `Contratto ${c.number}` : "Contratto in bozza"}
        back={
          from === "cliente"
            ? { href: `/clienti/${c.ownerId}`, label: row.ownerName }
            : from === "barca"
              ? { href: `/barche/${boat.id}`, label: boat.name }
              : from === "mappa" && c.berthId
                ? { href: `/mappa?posto=${c.berthId}`, label: "Mappa" }
                : { href: "/contratti", label: "Contratti" }
        }
        description={
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge>{CONTRACT_TYPE_LABEL[c.type]}</Badge>
            <ContractStatusBadge status={c.status} />
            {c.status === "attivo" && <PresenceBadge presence={c.presence} />}
          </span>
        }
        actions={
          <span className="flex flex-wrap gap-2">
            {(c.status === "bozza" || c.status === "attivo") && (
              <ButtonLink href={`/contratti/${id}/modifica`}>
                <Pencil size={16} aria-hidden="true" />
                Modifica
              </ButtonLink>
            )}
            <ButtonLink href={`/contratti/${id}/stampa`}>
              <Printer size={16} aria-hidden="true" />
              Stampa
            </ButtonLink>
            {open && (
              <ContractMoreMenu
                contractId={id}
                status={c.status}
                presence={c.presence}
                checkedIn={c.checkedInAt !== null}
                number={c.number ?? ""}
                deletable={deletable}
              />
            )}
          </span>
        }
      />

      {replacedNumber && c.status === "attivo" && c.number && (
        <div className="mb-5">
          <Notice tone="warn">
            <span className="block">
              Contratto modificato: il nuovo numero <strong>{c.number}</strong> sostituisce il n. <strong>{replacedNumber}</strong>.{" "}
              <strong>Ristampa il contratto</strong> e fallo firmare di nuovo: la copia con il numero {replacedNumber} non vale più.
            </span>
            {extraCents > 0 && (
              <span className="mt-1 block">
                Le rate erano già tutte incassate: c&apos;è un nuovo addebito di <strong>{formatMoney(extraCents)}</strong> per la differenza.
              </span>
            )}
            {refundCents > 0 && (
              <span className="mt-1 block">
                È già stato incassato <strong>{formatMoney(refundCents)}</strong> più del nuovo canone: registra il rimborso in contabilità.
              </span>
            )}
            <span className="mt-2 block">
              <ButtonLink href={`/contratti/${id}/stampa`}>
                <Printer size={16} aria-hidden="true" />
                Ristampa il contratto
              </ButtonLink>
            </span>
          </Notice>
        </div>
      )}

      {(activated || reopenedNumber || edited) && (
        <div className="mb-5">
          {activated && c.number && (
            <Notice tone="ok">
              Contratto attivato con il numero <strong>{c.number}</strong>.{gap && " Ha ripreso un numero che era rimasto libero nella numerazione."}
            </Notice>
          )}
          {reopenedNumber && c.status === "bozza" && (
            <Notice tone={gap ? "warn" : "sea"}>
              Il contratto è tornato in bozza e ha lasciato libero il numero <strong>{reopenedNumber}</strong>.{" "}
              {gap
                ? "Ora nella numerazione c'è un buco: lo riprenderà il primo contratto che verrà attivato."
                : "Era l'ultimo numero dell'anno: la numerazione resta senza buchi."}
            </Notice>
          )}
          {edited && c.status === "bozza" && <Notice tone="ok">Bozza aggiornata.</Notice>}
        </div>
      )}

      {/* Appena salvato o attivato un contratto già cominciato: la barca è già in porto? (finestra sopra la scheda) */}
      {activated && c.status === "attivo" && c.presence === "atteso" && c.startDate <= today && (
        <ArrivalQuestion contractId={id} startDate={c.startDate} today={today} />
      )}

      {open && (privacyMissing || insuranceExpired || !c.signedOn) && (
        <div className="mb-5 space-y-2">
          {privacyMissing && (
            <Notice>
              Il cliente non ha ancora firmato l&apos;informativa privacy.{" "}
              <Link href={`/clienti/${c.ownerId}/informativa`} className="link">
                Stampa il modulo
              </Link>
            </Notice>
          )}
          {insuranceExpired && <Notice tone="bad">L&apos;assicurazione della barca è scaduta il {formatDate(boat.insuranceExpiry)}.</Notice>}
          {!c.signedOn && c.status === "attivo" && (
            <Notice>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span>Il contratto non risulta ancora firmato: stampalo, fallo firmare e segna il giorno della firma.</span>
                <SignContractForm contractId={id} today={today} />
              </div>
            </Notice>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-5">
          <Card title="Riepilogo">
            <Details
              columns={3}
              items={[
                ["Cliente", <Link key="o" href={`/clienti/${c.ownerId}`} className="link">{row.ownerName}</Link>],
                ["Barca", <Link key="b" href={`/barche/${boat.id}`} className="link">{boat.name}</Link>],
                ["Dimensioni barca", formatDimensions(boat.lengthCm, boat.beamCm)],
                [
                  "Posto barca",
                  row.berthCode ? (
                    <Link key="p" href={`/mappa?posto=${c.berthId}`} className="link">
                      {row.berthCode}
                    </Link>
                  ) : (
                    <span className="text-warn">Da assegnare</span>
                  ),
                ],
                [c.type === "transito" ? "Arrivo" : "Inizio", formatDate(c.startDate)],
                [c.type === "transito" ? "Partenza" : "Fine", formatDate(c.endDate)],
                ["Canone posto barca (IVA incl.)", <strong key="a">{formatMoney(c.amountCents)}</strong>],
                ["Imponibile e IVA", `${formatMoney(netCents)} + ${formatMoney(vatCents)} (${c.vatRate}%)`],
                [
                  "Firmato il",
                  c.signedOn ? open ? <SignedOnValue key="f" contractId={id} signedOn={c.signedOn} today={today} /> : formatDate(c.signedOn) : null,
                ],
                ["Sostituisce", replacedNumbers.length ? replacedNumbers.map((r) => `n. ${r.number}`).join(", ") : null],
                ["Arrivo registrato", c.checkedInAt ? formatDateTime(c.checkedInAt) : null],
                ["Partenza registrata", c.checkedOutAt ? formatDateTime(c.checkedOutAt) : null],
                ["Note", open ? null : c.notes],
              ]}
            />
            {open && (
              <div className="mt-4 border-t border-line-soft pt-3">
                <ContractNotes contractId={id} notes={c.notes} />
              </div>
            )}
          </Card>

          <Card title="Altri spazi e spese" flush>
            {items.length === 0 ? (
              <EmptyState title="Nessuna voce aggiuntiva" description={open ? "Posti auto, sosta a terra, carrello, spese di gestione e rifiuti si aggiungono dal riquadro a lato." : undefined} />
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Voce</th>
                    <th>Periodo</th>
                    <th className="num">Importo</th>
                    {open && <th aria-label="Azioni" />}
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td>
                        {itemTitle(it)}
                        {it.vatRate === 0 && <span className="text-xs text-muted"> · senza IVA</span>}
                      </td>
                      <td className="whitespace-nowrap text-muted tabular-nums">
                        {it.startDate ? `${it.annual ? "Annuale · " : ""}${formatDate(it.startDate)} – ${formatDate(it.endDate)}` : "—"}
                      </td>
                      <td className="num">{formatMoney(it.amountCents)}</td>
                      {open && (
                        <td className="text-right">
                          <RemoveContractItemButton itemId={it.id} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5 text-right text-sm font-medium">
                      Totale contratto (posto barca + altre voci)
                    </td>
                    <td className="num px-3 py-2.5 font-semibold">{formatMoney(c.amountCents + itemsTotal)}</td>
                    {open && <td />}
                  </tr>
                </tfoot>
              </table>
            )}
          </Card>

          <Card title="Addebiti e incassi" flush>
            {chargeRows.length === 0 ? (
              <EmptyState
                title={c.status === "bozza" ? "Gli addebiti nascono all'attivazione" : "Nessun addebito"}
                description={c.status === "bozza" ? "Attiva il contratto per generare le rate da incassare." : undefined}
              />
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Scadenza</th>
                    <th>Descrizione</th>
                    <th>Stato</th>
                    <th className="num">Importo</th>
                    <th className="num">Incassato</th>
                  </tr>
                </thead>
                <tbody>
                  {chargeRows.map((ch) => (
                    <tr key={ch.id}>
                      <td className="whitespace-nowrap tabular-nums">{formatDate(ch.dueDate)}</td>
                      <td>
                        <Link href={`/contabilita/addebiti/${ch.id}`} className="link">
                          {ch.description}
                        </Link>
                      </td>
                      <td>
                        <ChargeStatusBadge status={ch.status} />
                      </td>
                      <td className="num">{formatMoney(ch.grossCents)}</td>
                      <td className="num text-muted">{formatMoney(ch.paidCents)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="px-3 py-2.5 text-right text-sm font-medium">
                      Da incassare <strong className={billed - paid > 0 ? "text-bad" : "text-ok"}>{formatMoney(billed - paid)}</strong>
                    </td>
                    <td className="num px-3 py-2.5 font-semibold">{formatMoney(billed)}</td>
                    <td className="num px-3 py-2.5 font-semibold">{formatMoney(paid)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </Card>

          {moveRows.length > 0 && (
            <Card title="Movimenti" flush>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Data e ora</th>
                    <th>Movimento</th>
                    <th>Operatore</th>
                  </tr>
                </thead>
                <tbody>
                  {moveRows.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap tabular-nums">{formatDateTime(m.at)}</td>
                      <td>
                        {MOVEMENT_LABEL[m.kind]}
                        {m.note && <span className="block text-xs text-muted">{m.note}</span>}
                      </td>
                      <td className="text-muted">{m.userName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          {c.status === "bozza" && (
            <Card title="Attivazione">
              {c.berthId ? (
                <>
                  <p className="mb-3 text-sm text-muted">Attivando il contratto il posto {row.berthCode} viene impegnato e nascono gli addebiti delle rate.</p>
                  <ActivateForm contractId={id} firstDueDate={c.startDate > today ? c.startDate : today} />
                </>
              ) : (
                <p className="text-sm text-muted">
                  Questa bozza non ha un posto barca: scegline uno con{" "}
                  <Link href={`/contratti/${id}/modifica`} className="link">
                    Modifica
                  </Link>
                  , poi attivala.
                </p>
              )}
            </Card>
          )}

          {c.status === "attivo" && (
            <Card title="In banchina">
              {c.startDate > today && c.presence === "atteso" ? (
                <p className="text-sm text-muted">Arrivo previsto il {formatDate(c.startDate)}.</p>
              ) : (
                <MovementButtons contractId={id} presence={c.presence} canArrive departing={c.endDate <= today} earlyDeparture />
              )}
            </Card>
          )}

          {open && (
            <Card title="Aggiungi spazio o spesa">
              <AddContractItemForm
                contractId={id}
                startDate={c.startDate}
                endDate={c.endDate}
                active={c.status === "attivo"}
                listExtras={listExtras}
                annualDefault={c.type === "annuale"}
                map={planMap}
              />
            </Card>
          )}

        </div>
      </div>
    </>
  );
});
