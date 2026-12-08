"use client";

import { startTransition, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { GripVertical, Map as MapIcon, Plus, Search } from "@/components/icons";
import { STATE_LABEL } from "@/lib/berth-states";
import { reorderPiers } from "@/server/settings-actions";
import type { PlanEditorData } from "@/server/plan-editor";
import { PierForm } from "../settings-forms";
import { PlanEditor } from "../pianta/plan-editor";
import { Drawer } from "./drawer";
import { PierDetail, type PierTab } from "./pier-detail";
import { stateCounts } from "./states";
import type { ManagerBerth, ManagerCategory, ManagerPier, ManagerUnit } from "./types";
import { confirmLeave } from "@/components/use-leave-guard";

/**
 * Pontili e posti: a sinistra l'elenco dei pontili (con occupazione di oggi e ordine da trascinare), a destra la scheda del pontile
 * scelto; sul telefono una cosa per volta. In alto «Trova un posto» e «Nuovo pontile». Nella linguetta «Sulla mappa» della scheda
 * c'è l'editor della pianta, inquadrato sul pontile (o sul tratto), a tutta larghezza.
 */
export function PiersManager({
  piers: initialPiers,
  berths,
  categories,
  hasPlan,
  initialPierId,
  moduleNames,
  editor,
}: {
  piers: ManagerPier[];
  berths: ManagerBerth[];
  categories: ManagerCategory[];
  hasPlan: boolean;
  initialPierId: string | null;
  /** Nomi dei moduli, per moduleKey(pontile, tratto, modulo). */
  moduleNames: Record<string, string>;
  /** Dati dell'editor della pianta; null senza pianta. */
  editor: PlanEditorData | null;
}) {
  const [order, setOrder] = useState(() => initialPiers.map((p) => p.id));
  const [currentId, setCurrentId] = useState(initialPierId ?? initialPiers[0]?.id ?? null);
  // Sul telefono: elenco o scheda (si apre la scheda se l'indirizzo indica già un pontile).
  const [showDetail, setShowDetail] = useState(Boolean(initialPierId));
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const drag = useRef<{ id: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  // Linguetta aperta nella scheda del pontile; resta la stessa passando da un pontile all'altro.
  const [tab, setTab] = useState<PierTab>("posti");
  // Mappa: tutto il pontile (unitId null) o un suo tratto. zoomPierId: il pontile su cui è inquadrata. Scegliendo un posto di un
  // altro pontile sulla mappa la scheda passa a quel pontile ma la mappa resta dov'è; scegliendo un pontile dall'elenco la mappa lo inquadra.
  const [map, setMap] = useState<{ unitId: string | null; zoomPierId: string | null }>({ unitId: null, zoomPierId: null });
  // Posti scelti: quelli toccati nella scheda sono gialli sulla mappa; quelli scelti sulla mappa diventano subito i posti scelti
  // della scheda (senza giallo: sulla mappa sono già evidenziati come scelti).
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [pickedFromMap, setPickedFromMap] = useState(false);
  // La mappa della darsena sotto la scheda: chiusa finché non si apre (con «Mostra sulla mappa» o «Sulla mappa»).
  const [mapOpen, setMapOpen] = useState(false);
  // Modifiche alla mappa non ancora salvate: chiudendo la mappa (o passando a «Darsena») si chiede conferma.
  const [mapDirty, setMapDirty] = useState(false);

  // Quando la pagina si aggiorna (pontili aggiunti, uniti, eliminati) l'ordine riparte da quello salvato.
  const serverOrder = initialPiers.map((p) => p.id).join(",");
  const [seenOrder, setSeenOrder] = useState(serverOrder);
  if (seenOrder !== serverOrder) {
    setSeenOrder(serverOrder);
    setOrder(serverOrder ? serverOrder.split(",") : []);
  }

  const byId = useMemo(() => new Map(initialPiers.map((p) => [p.id, p])), [initialPiers]);
  const piers = order.map((id) => byId.get(id)).filter((p): p is ManagerPier => Boolean(p));
  const current = (currentId && byId.get(currentId)) || piers[0] || null;
  const existingCodes = useMemo(() => new Set(berths.map((b) => b.code.toUpperCase())), [berths]);
  const total = stateCounts(berths);

  function open(id: string) {
    setCurrentId(id);
    setMap({ unitId: null, zoomPierId: id });
    setShowDetail(true);
    setFound(null);
    if (id !== currentId) {
      setPickedIds([]);
      setPickedFromMap(false);
    }
    window.history.replaceState(null, "", `?pontile=${id}`);
  }

  // «Trova un posto»: col codice esatto apre il pontile ed evidenzia il posto; altrimenti suggerisce.
  const q = query.trim().toUpperCase();
  const exact = q ? berths.find((b) => b.code.toUpperCase() === q) : undefined;
  const partial = q && !exact ? berths.filter((b) => b.code.toUpperCase().startsWith(q)).slice(0, 8) : [];
  function search(value: string) {
    setQuery(value);
    const hit = berths.find((b) => b.code.toUpperCase() === value.trim().toUpperCase());
    if (!hit) return setFound(null);
    setCurrentId(hit.pierId);
    setShowDetail(true);
    setFound(hit.id);
    setTab("posti");
    setPickedIds([hit.id]);
  }

  // Ordine: si trascina la maniglia; al rilascio si salva.
  function onHandleDown(e: PointerEvent, id: string) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id };
    setDragging(id);
  }
  function onHandleMove(e: PointerEvent) {
    if (!drag.current) return;
    const over = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest<HTMLElement>("[data-pier-row]")).find(Boolean);
    const overId = over?.dataset.pierRow;
    if (!overId || overId === drag.current.id) return;
    setOrder((prev) => {
      const next = prev.filter((x) => x !== drag.current!.id);
      next.splice(prev.indexOf(overId), 0, drag.current!.id);
      return next;
    });
  }
  function onHandleUp() {
    if (!drag.current) return;
    drag.current = null;
    setDragging(null);
    if (order.join(",") === serverOrder) return;
    const data = new FormData();
    data.set("ids", order.join(","));
    startTransition(async () => {
      const result = await reorderPiers(undefined, data);
      setOrderError(result?.ok ? null : (result?.message ?? "Ordine non salvato."));
    });
  }

  const units = (pier: ManagerPier): ManagerUnit[] => {
    const own = berths.filter((b) => b.pierId === pier.id);
    if (pier.sections.length === 0) return [{ sectionId: null, kind: null, title: "Posti", label: "", berths: own }];
    const known = new Set(pier.sections.map((s) => s.id));
    const loose = own.filter((b) => !b.sectionId || !known.has(b.sectionId));
    return [
      ...pier.sections.map((s) => ({ sectionId: s.id, kind: s.kind, title: s.label, label: s.label, berths: own.filter((b) => b.sectionId === s.id) })),
      ...(loose.length ? [{ sectionId: null, kind: null, title: "Posti non ancora in una banchina o un pontile", label: "", berths: loose }] : []),
    ];
  };

  // Strutture dell'editor da inquadrare: il tratto scelto o tutte quelle del pontile (i suoi tratti e il pontile stesso).
  const zoomPier = (map.zoomPierId && byId.get(map.zoomPierId)) || current;
  const zoomTo = zoomPier ? (map.unitId ? [map.unitId] : [zoomPier.id, ...zoomPier.sections.map((sec) => sec.id)]) : [];
  // Posti scelti sulla mappa: se sono di un altro pontile, la scheda passa a quel pontile.
  function onMapSelection(ids: string[]) {
    // Una scelta fatta sulla mappa diventa la scelta della scheda.
    setPickedIds(ids);
    setPickedFromMap(true);
    const pierId = ids.length ? berths.find((b) => b.id === ids[0])?.pierId : undefined;
    if (pierId && pierId !== currentId) {
      setCurrentId(pierId);
      setShowDetail(true);
      setFound(null);
      window.history.replaceState(null, "", `?pontile=${pierId}`);
    }
  }
  // Sulla mappa in giallo: i posti scelti o, senza scelta, il tratto aperto con «Sulla mappa».
  const highlightIds =
    pickedIds.length > 0
      ? pickedFromMap
        ? []
        : pickedIds
      : current && map.unitId && current.sections.length > 0
        ? berths.filter((b) => b.pierId === current.id && (map.unitId === current.id ? !current.sections.some((sec) => sec.id === b.sectionId) : b.sectionId === map.unitId)).map((b) => b.id)
        : [];
  function showMap(unitId: string | null) {
    setMap({ unitId, zoomPierId: current?.id ?? null });
    setMapOpen(true);
    setTab("posti");
    // La mappa sta sotto la scheda: ci si arriva scorrendo.
    requestAnimationFrame(() => document.getElementById("darsena-mappa")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  // Se i posti scelti vengono dalla mappa, cambiarli nella scheda (es. toglierne qualcuno) cambia anche la scelta sulla mappa.
  const [selectRequest, setSelectRequest] = useState<{ ids: string[]; seq: number }>({ ids: [], seq: 0 });
  function onCardPicked(ids: string[]) {
    setPickedIds(ids);
    if (pickedFromMap && mapOpen) setSelectRequest((r) => ({ ids, seq: r.seq + 1 }));
    else setPickedFromMap(false);
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input
            className="input pl-10"
            placeholder="Trova un posto (es. CN7)"
            aria-label="Trova un posto"
            value={query}
            onChange={(e) => search(e.target.value)}
            autoComplete="off"
          />
        </div>
        <p className="text-sm text-muted" aria-live="polite">
          {exact
            ? `${exact.code} è su ${byId.get(exact.pierId)?.name ?? ""} · ${STATE_LABEL[exact.state]}`
            : partial.length > 0
              ? `Forse: ${partial.map((b) => b.code).join(", ")}`
              : q
                ? "Nessun posto con questo codice."
                : ""}
        </p>
        <button type="button" className="btn btn-primary ml-auto" onClick={() => setCreating(true)}>
          <Plus size={16} aria-hidden="true" /> Nuova darsena
        </button>
      </div>

      {/* Con la mappa aperta la scheda usa tutta la larghezza dello schermo (data-wide, vedi il layout) e l'elenco si nasconde. */}
      {/* Darsene in una fascia in alto (schede affiancate): la scheda della darsena sotto usa tutta la larghezza.
          Con la mappa aperta la scheda usa tutta la larghezza dello schermo (data-wide, vedi il layout) e la fascia si nasconde. */}
      <div className="grid grid-cols-1 items-start gap-4">
        <section className={showDetail ? "max-lg:hidden" : ""} aria-label="Darsene">
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-sm text-muted">
            <span>
              <b className="text-ink">Totale porto</b> · {total.total} posti · <b className="text-ink tabular-nums">{total.busy}</b>{" "}
              {total.busy === 1 ? "occupato" : "occupati"} · <b className="text-ink tabular-nums">{total.free}</b> {total.free === 1 ? "libero" : "liberi"}
            </span>
            <span className="flex flex-wrap gap-x-3 text-xs">
              <Key className="bg-sea">Occupati</Key>
              <Key className="bg-ok/45">Liberi</Key>
              <Key className="bg-line">Non disponibili</Key>
            </span>
            {piers.length > 1 && <span className="text-xs lg:ml-auto">Trascina ⠿ per cambiare l&apos;ordine: vale per mappa, elenchi e tariffe.</span>}
          </div>
          {piers.length === 0 ? (
            <p className="card px-4 py-4 text-sm text-muted">Nessuna darsena: comincia da «Nuova darsena».</p>
          ) : (
            <ul
              className="grid grid-cols-1 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]"
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleUp}
            >
              {piers.map((p) => {
                const c = stateCounts(berths.filter((b) => b.pierId === p.id));
                const on = current?.id === p.id;
                return (
                  <li
                    key={p.id}
                    data-pier-row={p.id}
                    className={`relative flex items-stretch overflow-hidden rounded-xl border ${on ? "border-sea bg-sea-soft" : "border-line bg-card hover:bg-white"} ${
                      dragging === p.id ? "opacity-60 shadow-lg" : ""
                    }`}
                  >
                    <span
                      className="flex w-7 shrink-0 cursor-grab touch-none items-center justify-center text-faint hover:text-muted"
                      onPointerDown={(e) => onHandleDown(e, p.id)}
                      title="Trascina per cambiare l'ordine"
                      aria-hidden="true"
                    >
                      <GripVertical size={16} />
                    </span>
                    <button type="button" className="min-w-0 flex-1 py-2 pr-3 text-left" onClick={() => open(p.id)} aria-current={on ? "true" : undefined}>
                      <span className="flex items-baseline gap-1.5">
                        <span className="truncate font-semibold text-ink">{p.name}</span>
                        <span className="text-sm text-faint">{p.code}</span>
                        <span className={`badge ml-auto ${p.baseRate ? "bg-line-soft text-muted" : "bg-white text-sea-dark"}`}>{p.baseRate ? "Base" : "Propri"}</span>
                      </span>
                      <OccupancyBar c={c} />
                      <span className="mt-1 flex justify-between gap-2 text-xs text-muted tabular-nums">
                        <span>
                          {c.total} {c.total === 1 ? "posto" : "posti"}
                          {p.sections.length > 0 ? ` · ${p.sections.length} ${p.sections.length === 1 ? "struttura" : "strutture"}` : ""}
                        </span>
                        <span>
                          {c.busy} occ. · {c.free} lib.{c.stopped ? ` · ${c.stopped} n.d.` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {orderError && (
            <p className="mt-2 px-1 text-sm text-bad" role="alert">
              {orderError}
            </p>
          )}
        </section>

        <div className={showDetail ? "" : "max-lg:hidden"}>
          {current ? (
            <PierDetail
              key={current.id}
              pier={current}
              units={units(current)}
              categories={categories}
              piers={piers}
              existingCodes={existingCodes}
              hasPlan={hasPlan}
              moduleNames={moduleNames}
              tab={tab}
              onTab={(next) => (next === "posti" || confirmLeave(mapOpen && mapDirty)) && setTab(next)}
              onShowMap={editor ? showMap : undefined}
              picked={pickedIds}
              onPickedChange={onCardPicked}
              found={found && berths.find((b) => b.id === found)?.pierId === current.id ? found : null}
              onBack={() => setShowDetail(false)}
            />
          ) : (
            <div className="card px-4 py-6 text-sm text-muted">Crea la prima darsena con «Nuova darsena».</div>
          )}

          {/* Sotto la scheda, nella stessa pagina: la mappa della darsena, che si apre e si chiude qui. */}
          {current && editor && tab === "posti" && (
            <section id="darsena-mappa" className="card mt-4 scroll-mt-4" aria-label="Sulla mappa">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <MapIcon size={18} className="text-muted" aria-hidden="true" />
                <h3 className="text-[15px] font-semibold text-ink">
                  Sulla mappa
                  {mapOpen && map.unitId && map.unitId !== current.id && (
                    <span className="font-normal text-muted"> · {current.sections.find((sec) => sec.id === map.unitId)?.label}</span>
                  )}
                </h3>
                <span className="text-sm text-muted">
                  {mapOpen
                    ? highlightIds.length > 0
                      ? "In giallo i posti scelti qui sopra. Sposta, ruota e allinea, poi «Salva la pianta»."
                      : "Tocca i posti per sceglierli; sposta, ruota e allinea, poi «Salva la pianta»."
                    : "Dove stanno i posti di questa darsena: spostali, ruotali e allineali."}
                </span>
                <button type="button" className="btn btn-secondary btn-sm ml-auto" onClick={() => (mapOpen ? confirmLeave(mapDirty) && setMapOpen(false) : showMap(null))}>
                  {mapOpen ? "Chiudi la mappa" : "Mostra sulla mappa"}
                </button>
              </div>
              {mapOpen && (
                <div className="border-t border-line-soft px-4 py-4">
                  <PlanEditor
                    {...editor}
                    key={editor.key}
                    initialPierId={map.unitId ?? zoomTo.find((id) => editor.initialBerths.some((b) => b.pierId === id)) ?? current.id}
                    zoomTo={zoomTo}
                    highlightIds={highlightIds}
                    onSelectionChange={onMapSelection}
                    selectRequest={selectRequest}
                    onDirtyChange={setMapDirty}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {creating && (
        <Drawer title="Nuova darsena" onClose={() => setCreating(false)}>
          <PierForm nextOrder={piers.length} others={piers.map((p) => ({ id: p.id, code: p.code, name: p.name }))} />
        </Drawer>
      )}
    </>
  );
}

function OccupancyBar({ c }: { c: { total: number; busy: number; free: number; stopped: number } }) {
  const t = c.total || 1;
  return (
    <span
      className="mt-1.5 flex h-[7px] overflow-hidden rounded-full bg-line-soft"
      role="img"
      aria-label={`${c.busy} occupati, ${c.free} liberi, ${c.stopped} non disponibili`}
    >
      <span className="bg-sea" style={{ width: `${(c.busy / t) * 100}%` }} />
      <span className="bg-ok/45" style={{ width: `${(c.free / t) * 100}%` }} />
      <span className="bg-line" style={{ width: `${(c.stopped / t) * 100}%` }} />
    </span>
  );
}

function Key({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      <i className={`inline-block h-2.5 w-2.5 rounded-sm ${className}`} aria-hidden="true" />
      {children}
    </span>
  );
}
