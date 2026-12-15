"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Phone, Search } from "@/components/icons";
import { MovementButtons } from "@/components/movement-buttons";
import { Badge } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { formatDimensions } from "@/lib/format";
import { dockSearch, type DockSearchBerth, type DockSearchUpcoming, type DockSearchRow } from "@/lib/dock-search";

const PRESENCE: Record<DockSearchRow["presence"], { label: string; tone: "sea" | "warn" | "ok" | "bad" }> = {
  atteso: { label: "In arrivo", tone: "warn" },
  in_porto: { label: "In porto", tone: "ok" },
  fuori: { label: "Fuori in mare", tone: "sea" },
  partito: { label: "Partita", tone: "bad" },
};

/**
 * «Cerca posto o barca» in cima alla pagina Banchina: scrivi un codice («C7»), il nome o la matricola della barca o il nome del
 * proprietario e compaiono subito la barca, il telefono e i pulsanti dei movimenti. Un posto senza barca dice se è libero; le barche
 * con un contratto che comincia più avanti dicono quando arrivano. Mai le vecchie barche o quelle senza posto.
 */
export function DockSearch({
  rows,
  berths,
  upcoming,
  today,
}: {
  rows: DockSearchRow[];
  berths: DockSearchBerth[];
  upcoming: DockSearchUpcoming[];
  today: string;
}) {
  const [q, setQ] = useState("");
  const results = useMemo(() => dockSearch(q, rows, berths, upcoming), [q, rows, berths, upcoming]);
  const typed = q.trim().length > 0;
  return (
    <div className="card p-3">
      <label className="relative block">
        <span className="sr-only">Cerca posto o barca</span>
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Posto, barca o proprietario (es. C7, Albatros, Rossi)"
          className="input min-h-12 pl-10 text-[16px]"
          autoComplete="off"
          enterKeyHint="search"
        />
      </label>
      {typed && (
        <ul className="mt-2 divide-y divide-line-soft">
          {results.length === 0 && <li className="py-3 text-sm text-muted">Nessun posto o barca trovato.</li>}
          {results.map((r) =>
            r.kind === "boat" ? (
              <li key={r.row.contractId} className="flex flex-col gap-2 py-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 min-w-12 shrink-0 items-center justify-center rounded-md bg-deep px-2 font-display text-base font-semibold text-white">
                    {r.row.berthCode ?? "—"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-semibold text-ink">
                      <Link href={`/barche/${r.row.boatId}`} className="hover:underline">
                        {r.row.boatName}
                      </Link>
                    </p>
                    <p className="text-sm text-muted">{formatDimensions(r.row.lengthCm, r.row.beamCm)}</p>
                    <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink">
                      {r.row.ownerName}
                      {r.row.ownerPhone && (
                        <a href={`tel:${r.row.ownerPhone.replace(/\s/g, "")}`} className="link inline-flex items-center gap-1">
                          <Phone size={14} aria-hidden="true" />
                          {r.row.ownerPhone}
                        </a>
                      )}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge tone={PRESENCE[r.row.presence].tone}>{PRESENCE[r.row.presence].label}</Badge>
                      <Badge>fino al {formatDate(r.row.endDate)}</Badge>
                    </div>
                  </div>
                </div>
                <MovementButtons contractId={r.row.contractId} presence={r.row.presence} canArrive departing={r.row.endDate <= today} size="lg" />
                {r.row.berthId && (
                  <Link href={`/banchina/segnalazione?posto=${r.row.berthId}`} className="link text-sm">
                    Segnala un problema al posto {r.row.berthCode}
                  </Link>
                )}
              </li>
            ) : r.kind === "upcoming" ? (
              <li key={r.row.contractId} className="flex items-start gap-3 py-3">
                <span className="flex h-11 min-w-12 shrink-0 items-center justify-center rounded-md border border-line px-2 font-display text-base font-semibold text-ink">
                  {r.row.berthCode ?? "—"}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[16px] font-semibold text-ink">
                    <Link href={`/barche/${r.row.boatId}`} className="hover:underline">
                      {r.row.boatName}
                    </Link>
                  </p>
                  <p className="text-sm text-muted">
                    {formatDimensions(r.row.lengthCm, r.row.beamCm)}
                    {r.row.registration ? ` · ${r.row.registration}` : ""}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink">
                    {r.row.ownerName}
                    {r.row.ownerPhone && (
                      <a href={`tel:${r.row.ownerPhone.replace(/\s/g, "")}`} className="link inline-flex items-center gap-1">
                        <Phone size={14} aria-hidden="true" />
                        {r.row.ownerPhone}
                      </a>
                    )}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone="warn">Arriva il {formatDate(r.row.startDate)}</Badge>
                  </div>
                </div>
              </li>
            ) : (
              <li key={r.berth.id} className="flex items-center gap-3 py-3">
                <span className="flex h-11 min-w-12 shrink-0 items-center justify-center rounded-md border border-line px-2 font-display text-base font-semibold text-ink">
                  {r.berth.code}
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-ink">{r.berth.inService ? "Libero oggi" : "Non in servizio"}</p>
                  <span className="flex flex-wrap gap-x-3">
                    <Link href={`/mappa?posto=${r.berth.id}`} className="link">
                      Vedi sulla mappa
                    </Link>
                    <Link href={`/banchina/segnalazione?posto=${r.berth.id}`} className="link">
                      Segnala un problema
                    </Link>
                  </span>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}
