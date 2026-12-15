import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { Checklist, Phone, Plus } from "@/components/icons";
import { MovementButtons } from "@/components/movement-buttons";
import { page } from "@/components/page";
import { PortWeatherLine } from "@/components/port-weather";
import { ActionButton } from "@/components/form";
import { Badge, ButtonLink, Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { berths, marinas } from "@/db/schema";
import { OFFICE, requireMarina } from "@/lib/context";
import { formatDate, formatDateLong, formatDateTime, formatTime, parseISO, todayRome } from "@/lib/dates";
import { formatDimensions, formatMeters, formatMoney } from "@/lib/format";
import { CONTRACT_TYPE_LABEL, MOVEMENT_LABEL, TASK_KIND_LABEL, TASK_PRIORITY_LABEL } from "@/lib/labels";
import { getDockRows, getOpenTasks, getRecentMovements, getUndoableMovements, getUpcomingRows, type DockRow } from "@/server/dock";
import { undoMovementAction } from "@/server/dock-actions";
import { UNDO_MINUTES } from "@/lib/movement-undo";
import { DockSearch } from "./dock-search";
import { PushToggle } from "@/components/push-toggle";
import { isForMe, targetLabel } from "@/lib/task-assignee";
import { pushPublicKey } from "@/server/push";
import { TaskActions } from "./task-forms";
import { openRound } from "@/server/dock-rounds";
import { byBerthCode } from "@/server/berth-order";
import { one, type SearchParams } from "@/lib/params";

export const metadata: Metadata = { title: "Banchina" };

function BoatRow({ row, today, office, children }: { row: DockRow; today: string; office: boolean; children?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-3 border-b border-line-soft p-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-12 min-w-14 shrink-0 items-center justify-center rounded-md bg-deep px-2 font-display text-lg font-semibold text-white">
          {row.berthCode ?? "—"}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[17px] leading-tight font-semibold text-ink">
            <Link href={`/barche/${row.boatId}`} className="hover:underline">
              {row.boatName}
            </Link>
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {formatDimensions(row.lengthCm, row.beamCm)}
            {row.draftCm ? ` · pesc. ${formatMeters(row.draftCm)}` : ""} · {CONTRACT_TYPE_LABEL[row.type]}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-ink">
            {row.ownerName}
            {row.ownerPhone && (
              <a href={`tel:${row.ownerPhone.replace(/\s/g, "")}`} className="link inline-flex items-center gap-1">
                <Phone size={14} aria-hidden="true" />
                {row.ownerPhone}
              </a>
            )}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {children}
            {/* Le pendenze economiche le vedono solo ufficio e direzione. */}
            {office && row.dueCents > 0 && <Badge tone="bad">Da incassare {formatMoney(row.dueCents)}</Badge>}
          </div>
          {row.notes && <p className="mt-1.5 text-sm text-muted">{row.notes}</p>}
        </div>
      </div>
      <div className="shrink-0">
        <MovementButtons contractId={row.contractId} presence={row.presence} canArrive departing={row.endDate <= today} size="lg" />
      </div>
    </li>
  );
}

export default page(async function DockPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireMarina();
  const today = todayRome();
  const office = OFFICE.includes(ctx.role);
  const startOfDay = new Date(parseISO(today).getTime() - 2 * 3_600_000);

  const sp = await searchParams;
  const [rows, allTasks, moves, berthList, [marina], undoable, round, upcoming] = await Promise.all([
    getDockRows(ctx.marinaId, today),
    getOpenTasks(ctx.marinaId),
    getRecentMovements(ctx.marinaId, startOfDay),
    db
      .select({ id: berths.id, code: berths.code, status: berths.status })
      .from(berths)
      .where(eq(berths.marinaId, ctx.marinaId))
      .orderBy(...byBerthCode),
    db.select({ vhf: marinas.vhfChannel }).from(marinas).where(eq(marinas.id, ctx.marinaId)),
    getUndoableMovements(ctx.marinaId),
    openRound(db, ctx.marinaId),
    getUpcomingRows(ctx.marinaId, today),
  ]);
  // Per la ricerca: solo i dati che servono nel browser (niente importi).
  const searchRows = rows.map((r) => ({
    contractId: r.contractId,
    presence: r.presence,
    endDate: r.endDate,
    boatId: r.boatId,
    boatName: r.boatName,
    registration: r.registration,
    lengthCm: r.lengthCm,
    beamCm: r.beamCm,
    ownerName: r.ownerName,
    ownerPhone: r.ownerPhone,
    berthId: r.berthId,
    berthCode: r.berthCode,
  }));
  const searchBerths = berthList.map((b) => ({ id: b.id, code: b.code, inService: b.status === "attivo" }));

  const arrivals = rows.filter((r) => r.presence === "atteso");
  const departures = rows.filter((r) => r.presence !== "atteso" && r.endDate <= today);
  const away = rows.filter((r) => r.presence === "fuori" && r.endDate > today);
  const inPort = rows.filter((r) => r.presence === "in_porto" && r.endDate > today);
  // Filtro dell'elenco «In porto» a due livelli: prima la darsena (?darsena=), poi una sua banchina o un suo pontile (?struttura=).
  const byName = (x: [string, string], y: [string, string]) => x[1].localeCompare(y[1], "it", { numeric: true });
  const darseneInPort = [...new Map(inPort.filter((r) => r.darsenaId).map((r) => [r.darsenaId!, r.darsenaName ?? "—"])).entries()].sort(byName);
  const darsenaParam = one(sp.darsena);
  const sectionParam = one(sp.struttura);
  // Un vecchio collegamento con la sola struttura porta comunque alla sua darsena.
  const darsenaOfSection = inPort.find((r) => r.sectionId && r.sectionId === sectionParam)?.darsenaId ?? null;
  const darsenaSel = darseneInPort.some(([id]) => id === darsenaParam) ? darsenaParam : darsenaOfSection;
  const inDarsena = darsenaSel ? inPort.filter((r) => r.darsenaId === darsenaSel) : inPort;
  const sectionsInPort = darsenaSel
    ? [...new Map(inDarsena.filter((r) => r.sectionId).map((r) => [r.sectionId!, r.sectionName ?? "—"])).entries()].sort(byName)
    : [];
  const sectionSel = sectionsInPort.some(([id]) => id === sectionParam) ? sectionParam : null;
  const inPortShown = sectionSel ? inDarsena.filter((r) => r.sectionId === sectionSel) : inDarsena;
  // Segnalazioni: di base quelle per me (per tutti, per il mio ruolo, per me o scritte da me); «Tutte» le mostra tutte.
  const myTasks = allTasks.filter((t) => isForMe(t, { userId: ctx.user.id, role: ctx.role }));
  const allShown = one(sp.segnalazioni) === "tutte";
  const tasks = allShown ? allTasks : myTasks;
  const chip = (active: boolean) => `rounded-full border px-3 py-1.5 text-sm ${active ? "border-deep bg-deep text-white" : "border-line text-ink"}`;

  const summary: [string, number, string][] = [
    ["Arrivi", arrivals.length, "#arrivi"],
    ["Partenze", departures.length, "#partenze"],
    ["Fuori in mare", away.length, "#fuori"],
    ["Segnalazioni", myTasks.length, "#segnalazioni"],
  ];

  return (
    <>
      <PageHeader
        help="banchina"
        title="Banchina"
        actions={
          // Una riga sola, a tutta larghezza sul telefono: le scritte vanno a capo dentro il pulsante.
          <span className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <ButtonLink href="/banchina/segnalazione" variant="primary" className="min-w-0 px-2 text-center leading-tight whitespace-normal sm:px-4">
              <Plus size={18} aria-hidden="true" className="shrink-0" />
              Nuova segnalazione
            </ButtonLink>
            <ButtonLink href="/banchina/giro" className="min-w-0 px-2 text-center leading-tight whitespace-normal sm:px-4">
              <Checklist size={18} aria-hidden="true" className="shrink-0" />
              {round ? "Continua il giro" : "Giro di controllo"}
            </ButtonLink>
          </span>
        }
        description={
          <>
            <span className="inline-block first-letter:uppercase">{formatDateLong(today)}</span>
            {marina?.vhf ? ` · VHF canale ${marina.vhf}` : ""}
          </>
        }
      />

      {one(sp.segnalata) === "1" && (
        <div className="mb-4">
          <Notice tone="ok">Segnalazione registrata.</Notice>
        </div>
      )}

      <div className="mb-4">
        <DockSearch rows={searchRows} berths={searchBerths} upcoming={upcoming} today={today} />
      </div>

      {/* Appena registrati: «Annulla» per qualche minuto, se un tocco è finito sul pulsante sbagliato. */}
      {undoable.length > 0 && (
        <div className="mb-4 rounded-lg border border-sea/30 bg-sea-soft/60 p-3">
          <p className="text-sm font-semibold text-ink">Appena registrati</p>
          <p className="text-xs text-muted">Se hai sbagliato pulsante puoi annullare entro {UNDO_MINUTES} minuti.</p>
          <ul className="mt-2 divide-y divide-sea/15">
            {undoable.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-sm text-ink">
                  <strong>{MOVEMENT_LABEL[m.kind]}</strong> · {m.boatName}
                  {m.berthCode ? ` (${m.berthCode})` : ""}
                  <span className="text-muted">
                    {" "}
                    · {m.recordedAt ? formatTime(m.recordedAt) : ""}
                    {m.userName ? ` · ${m.userName}` : ""}
                  </span>
                </span>
                <ActionButton
                  action={undoMovementAction}
                  fields={{ movementId: m.id }}
                  size="sm"
                  confirm={`Annullare «${MOVEMENT_LABEL[m.kind]}» di ${m.boatName}? La barca torna com'era prima.`}
                >
                  Annulla
                </ActionButton>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {summary.map(([label, value, href]) => (
          <a key={label} href={href} className="card block p-3 transition-colors hover:border-faint">
            <p className="text-[28px] leading-none font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-[13px] font-medium text-muted">{label}</p>
          </a>
        ))}
      </div>

      <div className="mb-6">
        <Suspense fallback={null}>
          <PortWeatherLine marinaId={ctx.marinaId} role={ctx.role} />
        </Suspense>
      </div>

      <div className="space-y-6">
        <Card title={`Arrivi attesi (${arrivals.length})`} flush>
          <div id="arrivi" className="scroll-mt-20">
            {arrivals.length === 0 ? (
              <EmptyState title="Nessun arrivo atteso oggi" />
            ) : (
              <ul>
                {arrivals.map((r) => (
                  <BoatRow key={r.contractId} row={r} today={today} office={office}>
                    {r.startDate < today ? <Badge tone="warn">Atteso dal {formatDate(r.startDate)}</Badge> : <Badge tone="sea">Arriva oggi</Badge>}
                    <Badge>fino al {formatDate(r.endDate)}</Badge>
                  </BoatRow>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card title={`Partenze (${departures.length})`} flush>
          <div id="partenze" className="scroll-mt-20">
            {departures.length === 0 ? (
              <EmptyState title="Nessuna partenza prevista oggi" />
            ) : (
              <ul>
                {departures.map((r) => (
                  <BoatRow key={r.contractId} row={r} today={today} office={office}>
                    {r.endDate < today ? <Badge tone="bad">Doveva partire il {formatDate(r.endDate)}</Badge> : <Badge tone="buoy">Parte oggi</Badge>}
                    {r.presence === "fuori" && <Badge tone="sea">Ora fuori in mare</Badge>}
                  </BoatRow>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card title={`Fuori in mare (${away.length})`} flush>
          <div id="fuori" className="scroll-mt-20">
            {away.length === 0 ? (
              <EmptyState title="Nessuna barca fuori" description="Qui compaiono le barche uscite in mare che hanno il posto assegnato." />
            ) : (
              <ul>
                {away.map((r) => (
                  <BoatRow key={r.contractId} row={r} today={today} office={office} />
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card title={`In porto (${inPort.length})`} flush>
          <div id="in-porto" className="scroll-mt-20">
            {(darseneInPort.length > 1 || sectionsInPort.length > 1 || (darseneInPort.length === 1 && inPort.some((r) => r.sectionId))) && (
              <div className="space-y-2 border-b border-line-soft px-4 py-3">
                <nav className="flex flex-wrap gap-1.5" aria-label="Darsena">
                  <Link href="/banchina#in-porto" scroll={false} aria-current={!darsenaSel ? "page" : undefined} className={chip(!darsenaSel)}>
                    Tutti ({inPort.length})
                  </Link>
                  {darseneInPort.map(([id, name]) => (
                    <Link
                      key={id}
                      href={`/banchina?darsena=${id}#in-porto`}
                      scroll={false}
                      aria-current={darsenaSel === id && !sectionSel ? "page" : undefined}
                      className={chip(darsenaSel === id)}
                    >
                      {name} ({inPort.filter((r) => r.darsenaId === id).length})
                    </Link>
                  ))}
                </nav>
                {sectionsInPort.length > 0 && (
                  <nav className="flex flex-wrap gap-1.5 border-l-2 border-line pl-3" aria-label="Banchina o pontile">
                    <Link
                      href={`/banchina?darsena=${darsenaSel}#in-porto`}
                      scroll={false}
                      aria-current={!sectionSel ? "page" : undefined}
                      className={chip(!sectionSel)}
                    >
                      Tutta la darsena
                    </Link>
                    {sectionsInPort.map(([id, name]) => (
                      <Link
                        key={id}
                        href={`/banchina?darsena=${darsenaSel}&struttura=${id}#in-porto`}
                        scroll={false}
                        aria-current={sectionSel === id ? "page" : undefined}
                        className={chip(sectionSel === id)}
                      >
                        {name} ({inDarsena.filter((r) => r.sectionId === id).length})
                      </Link>
                    ))}
                  </nav>
                )}
              </div>
            )}
            {inPortShown.length === 0 ? (
              <EmptyState title="Nessuna barca in porto" />
            ) : (
              <ul>
                {inPortShown.map((r) => (
                  <BoatRow key={r.contractId} row={r} today={today} office={office} />
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card title={`Segnalazioni aperte (${tasks.length})`}>
          <div id="segnalazioni" className="scroll-mt-20">
            {myTasks.length !== allTasks.length && (
              <nav aria-label="Quali segnalazioni" className="-mt-1 mb-4 flex flex-wrap gap-2">
                <Link href="/banchina#segnalazioni" scroll={false} className={chip(!allShown)} aria-current={!allShown ? "page" : undefined}>
                  Per me ({myTasks.length})
                </Link>
                <Link href="/banchina?segnalazioni=tutte#segnalazioni" scroll={false} className={chip(allShown)} aria-current={allShown ? "page" : undefined}>
                  Tutte ({allTasks.length})
                </Link>
              </nav>
            )}
            {tasks.length === 0 ? (
              <p className="text-sm text-muted">Nessuna segnalazione aperta.</p>
            ) : (
              <ul className="-mx-4 -mt-4 mb-4">
                {tasks.map((t) => (
                  <li key={t.id} className="border-b border-line-soft px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {t.priority === "alta" && <Badge tone="bad">{TASK_PRIORITY_LABEL.alta}</Badge>}
                      {t.status === "in_corso" && <Badge tone="sea">In corso</Badge>}
                      <Badge>{TASK_KIND_LABEL[t.kind]}</Badge>
                      {t.berthCode && <Badge>Posto {t.berthCode}</Badge>}
                      {t.boatName && <Badge>{t.boatName}</Badge>}
                      {targetLabel({ role: t.assigneeRole, userId: t.assigneeId, userName: t.assigneeName }) && (
                        <Badge tone="sea">Per: {targetLabel({ role: t.assigneeRole, userId: t.assigneeId, userName: t.assigneeName })}</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 font-medium text-ink">{t.title}</p>
                    {t.description && <p className="mt-0.5 text-sm text-muted">{t.description}</p>}
                    {t.hasPhoto && (
                      <a href={`/segnalazioni/${t.id}/foto`} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                        {/* eslint-disable-next-line @next/next/no-img-element -- foto della segnalazione servita dall'app */}
                        <img src={`/segnalazioni/${t.id}/foto`} alt={`Foto: ${t.title}`} className="h-24 w-32 rounded-md border border-line object-cover" loading="lazy" />
                      </a>
                    )}
                    <p className="mt-1 text-xs text-faint">
                      {t.createdByName ?? "—"} · {formatDateTime(t.createdAt)}
                    </p>
                    <TaskActions taskId={t.id} status={t.status === "in_corso" ? "in_corso" : "aperta"} />
                  </li>
                ))}
              </ul>
            )}
            <ButtonLink href="/banchina/segnalazione" variant="primary" size="lg" className={tasks.length === 0 ? "mt-3" : ""}>
              <Plus size={20} aria-hidden="true" />
              Nuova segnalazione
            </ButtonLink>
            <div className="mt-4">
              <PushToggle publicKey={ctx.accountManager ? null : pushPublicKey()} staff />
            </div>
          </div>
        </Card>

        <Card title="Movimenti di oggi" flush>
          {moves.length === 0 ? (
            <EmptyState title="Nessun movimento registrato oggi" />
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Ora</th>
                  <th>Movimento</th>
                  <th>Barca</th>
                  <th>Posto</th>
                  <th>Operatore</th>
                </tr>
              </thead>
              <tbody>
                {moves.map((m) => (
                  <tr key={m.id}>
                    <td className="tabular-nums">{formatTime(m.at)}</td>
                    <td>{MOVEMENT_LABEL[m.kind]}</td>
                    <td>
                      <Link href={`/barche/${m.boatId}`} className="link">
                        {m.boatName}
                      </Link>
                    </td>
                    <td>{m.berthCode ?? "—"}</td>
                    <td className="text-muted">{m.userName ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
});
