import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { Checklist } from "@/components/icons";
import { ActionButton } from "@/components/form";
import { page } from "@/components/page";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { berths, dockRoundChecks, dockRounds, pierSections, piers, users } from "@/db/schema";
import { visibleUser } from "@/lib/account-manager";
import { requireMarina } from "@/lib/context";
import { formatDateTime, todayRome } from "@/lib/dates";
import { one, uuidOrNull, type SearchParams } from "@/lib/params";
import { byBerthCode } from "@/server/berth-order";
import { getDockRows } from "@/server/dock";
import { finishRoundAction, startRoundAction } from "@/server/dock-actions";
import { openRound, roundEnded } from "@/server/dock-rounds";
import { RoundBerthRow, type RoundBerth } from "./round-forms";

export const metadata: Metadata = { title: "Giro di controllo" };

/** Riepilogo di un giro: quanti a posto, quanti problemi. */
async function roundCounts(marinaId: string, roundId: string) {
  const rows = await db
    .select({ result: dockRoundChecks.result, n: sql<number>`count(*)::int` })
    .from(dockRoundChecks)
    .where(and(eq(dockRoundChecks.roundId, roundId), eq(dockRoundChecks.marinaId, marinaId)))
    .groupBy(dockRoundChecks.result);
  return { ok: rows.find((r) => r.result === "ok")?.n ?? 0, problems: rows.find((r) => r.result === "problema")?.n ?? 0 };
}

// Giro di controllo della banchina: i posti in servizio uno per uno, «A posto» o «Problema» (che crea la segnalazione).
export default page(async function RoundPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireMarina();
  const sp = await searchParams;
  const today = todayRome();
  const round = await openRound(db, ctx.marinaId);

  const berthRows = await db
    .select({
      id: berths.id,
      code: berths.code,
      unitId: sql<string>`coalesce(${pierSections.id}, ${piers.id})`,
      unitName: sql<string>`coalesce(${pierSections.label}, ${piers.name})`,
    })
    .from(berths)
    .innerJoin(piers, eq(piers.id, berths.pierId))
    .leftJoin(pierSections, eq(pierSections.id, berths.sectionId))
    .where(and(eq(berths.marinaId, ctx.marinaId), eq(berths.status, "attivo")))
    .orderBy(...byBerthCode);
  const total = berthRows.length;

  // Giro appena terminato (?fatto=): il riepilogo.
  const doneId = uuidOrNull(one(sp.fatto));
  const [done] = doneId
    ? await db
        .select({ id: dockRounds.id, finishedAt: dockRounds.finishedAt, berthCount: dockRounds.berthCount })
        .from(dockRounds)
        .where(and(eq(dockRounds.id, doneId), eq(dockRounds.marinaId, ctx.marinaId)))
        .limit(1)
    : [];
  const doneCounts = done ? await roundCounts(ctx.marinaId, done.id) : null;

  const history = await db
    .select({
      id: dockRounds.id,
      startedAt: dockRounds.startedAt,
      finishedAt: dockRounds.finishedAt,
      berthCount: dockRounds.berthCount,
      who: users.name,
      ok: sql<number>`(select count(*)::int from dock_round_checks c where c.round_id = "dock_rounds"."id" and c.result = 'ok')`,
      problems: sql<number>`(select count(*)::int from dock_round_checks c where c.round_id = "dock_rounds"."id" and c.result = 'problema')`,
    })
    .from(dockRounds)
    .leftJoin(users, and(eq(users.id, dockRounds.startedBy), visibleUser()))
    .where(and(eq(dockRounds.marinaId, ctx.marinaId), roundEnded))
    .orderBy(desc(dockRounds.startedAt))
    .limit(5);

  const header = <PageHeader title="Giro di controllo" back={{ href: "/banchina", label: "Banchina" }} help="banchina" />;
  const historyCard =
    history.length > 0 ? (
      <Card title="Ultimi giri" flush>
        <ul>
          {history.map((h) => (
            <li key={h.id} className="border-b border-line-soft px-4 py-2.5 text-sm last:border-b-0">
              <span className="font-medium text-ink">{formatDateTime(h.startedAt)}</span>
              {h.who ? <span className="text-muted"> · {h.who}</span> : null}
              <span className="block text-muted">
                {h.ok} a posto · {h.problems} {h.problems === 1 ? "problema" : "problemi"} · {Math.max(0, h.berthCount - h.ok - h.problems)} non controllati
              </span>
            </li>
          ))}
        </ul>
      </Card>
    ) : null;

  if (!round) {
    return (
      <>
        {header}
        {done && doneCounts && (
          <div className="mb-4">
            <Notice tone="ok">
              Giro terminato. A posto: <strong>{doneCounts.ok}</strong> · Problemi segnalati: <strong>{doneCounts.problems}</strong>
              {done.berthCount - doneCounts.ok - doneCounts.problems > 0
                ? ` · Non controllati: ${done.berthCount - doneCounts.ok - doneCounts.problems}`
                : ""}
              .
            </Notice>
          </div>
        )}
        <Card>
          <div className="space-y-3">
            <p className="text-sm text-muted">
              Passa i posti uno per uno: per ognuno tocca «A posto» o «Problema». Con «Problema» scrivi cosa non va (e scatta una foto se
              serve): nasce una segnalazione sul posto. Il giro resta aperto finché non lo termini, anche se chiudi l&apos;app; dopo 12 ore si chiude da solo.
            </p>
            {total === 0 ? (
              <EmptyState title="Nessun posto in servizio" />
            ) : (
              <ActionButton action={startRoundAction} variant="primary" size="lg">
                <Checklist size={20} aria-hidden="true" />
                Inizia il giro ({total} posti)
              </ActionButton>
            )}
          </div>
        </Card>
        {historyCard && <div className="mt-5">{historyCard}</div>}
      </>
    );
  }

  const checks = await db
    .select({ berthId: dockRoundChecks.berthId, result: dockRoundChecks.result, taskId: dockRoundChecks.taskId })
    .from(dockRoundChecks)
    .where(and(eq(dockRoundChecks.roundId, round.id), eq(dockRoundChecks.marinaId, ctx.marinaId)));
  const checkOf = new Map(checks.map((c) => [c.berthId, c]));
  const occupants = new Map(
    (await getDockRows(ctx.marinaId, today)).filter((r) => r.berthId).map((r) => [r.berthId!, { boatId: r.boatId, boatName: r.boatName, presence: r.presence }]),
  );
  const all: (RoundBerth & { unitId: string; unitName: string })[] = berthRows.map((b) => {
    const occupant = occupants.get(b.id);
    const check = checkOf.get(b.id);
    return {
      id: b.id,
      code: b.code,
      unitId: b.unitId,
      unitName: b.unitName,
      boatId: occupant?.boatId ?? null,
      boatName: occupant?.boatName ?? null,
      presence: occupant?.presence ?? null,
      result: check?.result ?? null,
      taskId: check?.taskId ?? null,
    };
  });
  const checked = all.filter((b) => b.result).length;
  const problems = all.filter((b) => b.result === "problema").length;

  // Filtri: banchina o pontile (?struttura=) e «solo da controllare» (?da=1).
  const units = [...new Map(all.map((b) => [b.unitId, b.unitName])).entries()].sort((x, y) => x[1].localeCompare(y[1], "it", { numeric: true }));
  const unitParam = one(sp.struttura);
  const unit = units.some(([id]) => id === unitParam) ? unitParam : null;
  const todoOnly = one(sp.da) === "1";
  const shown = all.filter((b) => (!unit || b.unitId === unit) && (!todoOnly || !b.result));
  const href = (u: string | null, todo: boolean) => {
    const q = new URLSearchParams();
    if (u) q.set("struttura", u);
    if (todo) q.set("da", "1");
    const s = q.toString();
    return `/banchina/giro${s ? `?${s}` : ""}`;
  };
  const chip = (active: boolean) => `rounded-full border px-3 py-1.5 text-sm ${active ? "border-deep bg-deep text-white" : "border-line text-ink"}`;
  const left = total - checked;
  const finish = (
    <ActionButton
      action={finishRoundAction}
      fields={{ roundId: round.id }}
      variant={left === 0 ? "primary" : "secondary"}
      confirm={left > 0 ? `Restano ${left} posti da controllare. Terminare il giro lo stesso?` : undefined}
    >
      Termina il giro
    </ActionButton>
  );

  return (
    <>
      {header}
      <div className="card mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[28px] leading-none font-semibold tabular-nums">
              {checked} <span className="text-base font-normal text-muted">di {total} controllati</span>
            </p>
            <p className="mt-1 text-sm text-muted">
              Iniziato {formatDateTime(round.startedAt)}
              {problems > 0 ? ` · ${problems} ${problems === 1 ? "problema" : "problemi"}` : ""}
            </p>
          </div>
          {finish}
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-line-soft" aria-hidden="true">
          <div className="h-full bg-ok" style={{ width: `${total ? Math.round((checked / total) * 100) : 0}%` }} />
        </div>
      </div>

      <nav className="mb-3 flex flex-wrap gap-1.5" aria-label="Filtri del giro">
        <Link href={href(unit, !todoOnly)} scroll={false} className={chip(todoOnly)} aria-pressed={todoOnly}>
          Solo da controllare ({left})
        </Link>
        {units.length > 1 && (
          <>
            <Link href={href(null, todoOnly)} scroll={false} className={chip(unit === null)}>
              Tutti
            </Link>
            {units.map(([id, name]) => (
              <Link key={id} href={href(id, todoOnly)} scroll={false} className={chip(unit === id)}>
                {name}
              </Link>
            ))}
          </>
        )}
      </nav>

      <Card flush>
        {shown.length === 0 ? (
          <EmptyState title={todoOnly ? "Tutti i posti qui sono controllati" : "Nessun posto"} />
        ) : (
          <ul>
            {shown.map((b) => (
              <RoundBerthRow key={`${b.id}-${b.result ?? ""}`} roundId={round.id} berth={b} />
            ))}
          </ul>
        )}
      </Card>
      <div className="mt-4 flex justify-end">{finish}</div>
    </>
  );
});
