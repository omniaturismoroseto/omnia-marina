"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { SavedHistoryButtons } from "@/components/saved-history";
import { ActionButton, Form, FormMessage, SelectField, Submit } from "@/components/form";
import { ChevronLeft, Ellipsis, Map as MapIcon, Pencil, Plus, X } from "@/components/icons";
import { STATE_LABEL } from "@/lib/berth-states";
import { compareCodes } from "@/lib/berth-codes";
import { moduleCodes, stripModules } from "@/lib/pier-strip";
import { deletePier, mergePierInto, organizeStructuresAction } from "@/server/settings-actions";
import { PierForm } from "../settings-forms";
import { AddBerthsPanel } from "./add-berths";
import { BerthEditor } from "./berth-panel";
import { BulkCodesForm, BulkDeleteForm, BulkEditForm, BulkSectionForm, MoveToSectionForm, pickedSummary } from "./bulk-forms";
import { Drawer } from "./drawer";
import { STATE_CELL, STATE_ORDER, stateCounts } from "./states";
import { moduleKey, type ManagerBerth, type ManagerCategory, type ManagerPier, type ManagerUnit } from "./types";
import { ArrangeForm, BowForm, ModuleNameForm, NewSectionForm, NumberingForm, RenameSectionForm, SplitSectionForm } from "./unit-tools";

type Bulk = "codes" | "numbers" | "bow" | "move" | "section" | "delete";
type UnitAction = "arrange" | "rename" | "split" | "bow";

const unitKey = (u: ManagerUnit) => u.sectionId ?? "pontile";

// Lettere più usate nei codici (CN1, CN2 → CN), per proporre la sigla dei posti nuovi.
function commonPrefix(list: { code: string }[], fallback: string): string {
  const counts = new Map<string, number>();
  for (const b of list) {
    const p = b.code.replace(/\d+$/, "");
    counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || fallback;
}

function nextNumber(prefix: string, codes: string[]): number {
  const numbers = codes.map((c) => (c.startsWith(prefix) ? Number.parseInt(c.slice(prefix.length), 10) : Number.NaN)).filter(Number.isFinite);
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}

export type PierTab = "posti" | "pontile";

const TABS: { id: PierTab; label: string }[] = [
  { id: "posti", label: "Posti" },
  { id: "pontile", label: "Darsena" },
];

/**
 * Scheda di una darsena (record di `piers`) in due linguette: «Posti» (banchina per banchina e pontile per pontile; si tocca un
 * posto e a destra si modifica, se ne toccano altri e si modificano insieme), sotto la scheda c'è la mappa della darsena
 * (in PiersManager) e «Darsena» (nome, sigla, prezzi, unione ed eliminazione). Una darsena con posti fuori dalle strutture propone
 * «Dividi in banchine e pontili» (ogni modulo della pianta diventa una struttura).
 */
export function PierDetail({
  pier,
  units,
  categories,
  piers,
  existingCodes,
  hasPlan,
  moduleNames,
  tab,
  onTab,
  onShowMap,
  picked: pickedIds,
  onPickedChange,
  found,
  onBack,
}: {
  pier: ManagerPier;
  units: ManagerUnit[];
  categories: ManagerCategory[];
  piers: ManagerPier[];
  existingCodes: Set<string>;
  hasPlan: boolean;
  /** Nomi dei moduli, per moduleKey(pontile, tratto, modulo). */
  moduleNames: Record<string, string>;
  tab: PierTab;
  onTab: (tab: PierTab) => void;
  /** Apre la mappa sotto i posti, inquadrata sulla darsena (null) o su una banchina o un pontile; manca senza pianta. */
  onShowMap?: (unitId: string | null) => void;
  /** Posti scelti (restano scelti passando alla mappa e tornando). */
  picked: string[];
  onPickedChange: (ids: string[]) => void;
  /** Posto trovato con «Trova un posto»: si evidenzia. */
  found: string | null;
  onBack: () => void;
}) {
  const all = useMemo(() => units.flatMap((u) => u.berths).sort((a, b) => compareCodes(a.code, b.code)), [units]);
  const picked = useMemo(() => new Set(pickedIds), [pickedIds]);
  const [lastPick, setLastPick] = useState<string | null>(null);
  const [bulk, setBulk] = useState<Bulk | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [add, setAdd] = useState<{ sectionId: string | null } | null>(null);
  const [unitAction, setUnitAction] = useState<{ key: string; action: UnitAction } | null>(null);
  const editorRef = useRef<HTMLElement>(null);

  const selected = all.filter((b) => picked.has(b.id));
  const c = stateCounts(all);
  const multi = pier.sections.length > 0;
  // Posti non ancora in una banchina o un pontile: la darsena va divisa.
  const loose = units.find((u) => u.sectionId === null)?.berths ?? [];
  const [creatingSection, setCreatingSection] = useState(false);
  const byCategory = categories.map((cat) => ({ cat, n: all.filter((b) => b.categoryId === cat.id).length })).filter((x) => x.n > 0);
  const codes = useMemo(() => [...existingCodes], [existingCodes]);
  // Banchine e pontili (o la darsena, per i posti fuori dalle strutture) dei posti indicati: «Gira la prua delle barche».
  const bowNames = (list: ManagerBerth[]) =>
    units.filter((u) => u.berths.some((b) => list.some((x) => x.id === b.id))).map((u) => (u.sectionId ? u.title : pier.name));
  const sameUnit = units.find((u) => selected.length > 0 && selected.every((b) => u.berths.some((x) => x.id === b.id)));

  // Il posto trovato si porta in vista.
  useEffect(() => {
    if (!found) return;
    document.querySelector(`[data-berth="${found}"]`)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  }, [found]);

  const setPicked = (ids: Iterable<string>) => onPickedChange([...new Set(ids)]);
  const clearPicked = () => {
    setPicked([]);
    setBulk(null);
  };
  const pickMany = (list: ManagerBerth[]) => setPicked([...pickedIds, ...list.map((b) => b.id)]);

  // Scelta trascinando col mouse: premuto su un posto e passando sugli altri, si aggiungono (o si tolgono, se il primo era già scelto).
  const paint = useRef<{ start: string; add: boolean; base: string[]; touched: Set<string>; moved: boolean } | null>(null);
  // Dopo un trascinamento o l'apertura del menu, il clic che segue non deve cambiare la scelta.
  const skipClick = useRef(false);
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const end = () => {
      if (paint.current?.moved) skipClick.current = true;
      paint.current = null;
      if (longPress.current) window.clearTimeout(longPress.current.timer);
      longPress.current = null;
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, []);

  function pickFromMenu(run: () => void) {
    setMenu(null);
    run();
  }
  function openMenu(b: ManagerBerth, x: number, y: number) {
    // Su un posto non scelto il menu vale per quel posto solo; su un posto scelto, per tutti i posti scelti.
    if (!picked.has(b.id)) setPicked([b.id]);
    setLastPick(b.id);
    setMenu({ x, y });
  }
  const gestures: BerthGestures = {
    onDown(e, b) {
      skipClick.current = false;
      if (e.pointerType === "mouse") {
        if (e.button !== 0 || e.shiftKey) return;
        paint.current = { start: b.id, add: !picked.has(b.id), base: pickedIds, touched: new Set([b.id]), moved: false };
        return;
      }
      // Dito: tenendo premuto si apre il menu.
      const x = e.clientX;
      const y = e.clientY;
      if (longPress.current) window.clearTimeout(longPress.current.timer);
      longPress.current = {
        x,
        y,
        timer: window.setTimeout(() => {
          longPress.current = null;
          skipClick.current = true;
          navigator.vibrate?.(15);
          openMenu(b, x, y);
        }, 500),
      };
    },
    onMove(e) {
      const lp = longPress.current;
      if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) {
        window.clearTimeout(lp.timer);
        longPress.current = null;
      }
    },
    onEnter(e, b) {
      const p = paint.current;
      if (!p || !(e.buttons & 1) || p.touched.has(b.id)) return;
      p.touched.add(b.id);
      p.moved = true;
      const next = p.add ? [...p.base, ...p.touched] : p.base.filter((id) => !p.touched.has(id));
      setPicked(next);
      setLastPick(b.id);
    },
    onContext(e, b) {
      e.preventDefault();
      if (menu) return;
      if (longPress.current) window.clearTimeout(longPress.current.timer);
      longPress.current = null;
      skipClick.current = true;
      openMenu(b, e.clientX, e.clientY);
    },
  };

  function onBerth(e: MouseEvent, b: ManagerBerth) {
    // Il clic che segue un trascinamento o l'apertura del menu si salta (una volta sola).
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    if (e.shiftKey && lastPick) {
      const i = all.findIndex((x) => x.id === lastPick);
      const j = all.findIndex((x) => x.id === b.id);
      pickMany(all.slice(Math.min(i, j), Math.max(i, j) + 1));
    } else {
      setPicked(picked.has(b.id) ? pickedIds.filter((id) => id !== b.id) : [...pickedIds, b.id]);
    }
    setLastPick(b.id);
  }

  const action = "block w-full rounded-md px-2 py-2 text-left text-sm text-sea-dark hover:bg-sea-soft/60";

  return (
    <section className="card min-w-0" aria-label={pier.name}>
      {/* Intestazione */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3">
        <button type="button" className="btn btn-ghost btn-sm -ml-2 lg:hidden" onClick={onBack}>
          <ChevronLeft size={18} aria-hidden="true" /> Darsene
        </button>
        <h2 className="flex flex-wrap items-baseline gap-2 text-lg font-semibold text-ink">
          {pier.name} <span className="text-[15px] font-medium text-faint">{pier.code}</span>
        </h2>
        <span className="text-sm text-muted">
          {c.total} {c.total === 1 ? "posto" : "posti"} · {c.busy} {c.busy === 1 ? "occupato" : "occupati"} · {c.free} {c.free === 1 ? "libero" : "liberi"}
          {c.stopped ? ` · ${c.stopped} non disponibili` : ""} · {pier.baseRate ? "tariffa base" : "prezzi propri"}
        </span>
        <span className="ml-auto">
          <SavedHistoryButtons area="pontile" targetId={pier.id} undo={pier.history.undo} redo={pier.history.redo} />
        </span>
      </div>
      <div role="tablist" aria-label="Sezioni del pontile" className="mt-2 flex gap-1 overflow-x-auto border-b border-line-soft px-4">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => onTab(t.id)}
            className={`-mb-px min-h-11 shrink-0 border-b-[3px] px-4 text-[15px] ${tab === t.id ? "border-sea font-semibold text-sea-dark" : "border-transparent font-medium text-muted hover:text-ink"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "posti" && (
        <div className="grid grid-cols-1 items-start gap-4 px-4 py-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              {all.length > 0 && (
                <>
                  <span className="mr-1 text-muted">Scegli:</span>
                  <Chip onClick={() => pickMany(all)}>Tutti</Chip>
                  <Chip onClick={() => pickMany(all.filter((b) => b.side === "sx"))}>Lato sinistro</Chip>
                  <Chip onClick={() => pickMany(all.filter((b) => b.side === "dx"))}>Lato destro</Chip>
                  {multi && units.map((u) => <Chip key={unitKey(u)} onClick={() => pickMany(u.berths)}>{u.title}</Chip>)}
                  {byCategory.length > 1 &&
                    byCategory.map(({ cat }) => (
                      <Chip key={cat.id} onClick={() => pickMany(all.filter((b) => b.categoryId === cat.id))}>
                        {cat.name}
                      </Chip>
                    ))}
                  {/* Sempre presente (spento senza scelta): se comparisse al primo posto scelto, la riga andrebbe a capo e i posti si sposterebbero sotto il mouse. */}
                  <Chip onClick={clearPicked} disabled={selected.length === 0}>
                    Nessuno
                  </Chip>
                </>
              )}
              <span className="flex-1" />
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setCreatingSection((v) => !v)}>
                {creatingSection ? (
                  "Chiudi"
                ) : (
                  <>
                    <Plus size={16} aria-hidden="true" /> Banchina o pontile
                  </>
                )}
              </button>
              <button type="button" className={`btn btn-sm ${add ? "btn-secondary" : "border-sea bg-sea-soft text-sea-dark hover:bg-white"}`} onClick={() => setAdd(add ? null : { sectionId: null })}>
                {add ? (
                  "Chiudi"
                ) : (
                  <>
                    <Plus size={16} aria-hidden="true" /> Aggiungi posti
                  </>
                )}
              </button>
            </div>

            {creatingSection && (
              <div className="rounded-md border border-line-soft bg-paper p-3">
                <NewSectionForm pierId={pier.id} onDone={() => setCreatingSection(false)} />
              </div>
            )}

            {loose.length > 0 && (
              <div className="space-y-2 rounded-md border border-warn/30 bg-warn-soft p-3 text-sm">
                <p className="font-medium text-ink">Questa darsena non è ancora divisa in banchine e pontili.</p>
                <p className="text-muted">
                  Ogni parte staccata riconosciuta sulla mappa (prima si chiamava «modulo») diventa una banchina o un pontile, con un nome che poi
                  cambi; i posti non ancora sulla mappa ne fanno una a parte. Codici, misure e contratti non cambiano, e si può annullare con «Indietro».
                </p>
                <ActionButton action={organizeStructuresAction} fields={{ pierId: pier.id }} size="sm">
                  Dividi in banchine e pontili
                </ActionButton>
              </div>
            )}

            {add && (
              <AddBerthsPanel
                key={add.sectionId ?? "pontile"}
                pierId={pier.id}
                pierName={pier.name}
                prefix={commonPrefix(units.find((u) => u.sectionId === add.sectionId)?.berths ?? all, pier.code)}
                nextNumber={nextNumber(commonPrefix(units.find((u) => u.sectionId === add.sectionId)?.berths ?? all, pier.code), codes)}
                sections={pier.sections}
                sectionId={add.sectionId}
                categories={categories}
                existingCodes={existingCodes}
                hasPlan={hasPlan}
              />
            )}

            {all.length === 0 && !add && <p className="text-sm text-muted">Questa darsena non ha ancora posti: crea una banchina o un pontile, poi «Aggiungi posti».</p>}

            {/* Posti, tratto per tratto (un pontile senza tratti ne ha uno solo, senza intestazione). */}
            {units.map((u) => {
              const uc = stateCounts(u.berths);
              const key = unitKey(u);
              const open = unitAction?.key === key ? unitAction.action : null;
              const toggle = (next: UnitAction) => setUnitAction(open === next ? null : { key, action: next });
              const strip = (
                <BerthStrip berths={u.berths} picked={picked} found={found} onBerth={onBerth} gestures={gestures} pierId={pier.id} sectionId={u.sectionId} moduleNames={moduleNames} />
              );
              if (!multi) return <div key={key}>{strip}</div>;
              return (
                <section key={key} className="rounded-md border border-line-soft bg-white/70 p-3" aria-label={u.title}>
                  <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                      {u.kind && <span className={`badge ${u.kind === "pontile" ? "bg-sea-soft text-sea-dark" : "bg-line-soft text-muted"}`}>{u.kind === "pontile" ? "Pontile" : "Banchina"}</span>}
                      {u.title}
                    </h3>
                    <span className="text-sm text-muted">
                      {uc.total} {uc.total === 1 ? "posto" : "posti"} · {uc.busy} {uc.busy === 1 ? "occupato" : "occupati"} · {uc.free} {uc.free === 1 ? "libero" : "liberi"}
                    </span>
                    <span className="flex flex-1 flex-wrap items-center justify-end gap-2">
                      {onShowMap && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onShowMap(u.sectionId ?? pier.id)}>
                          <MapIcon size={15} aria-hidden="true" /> Sulla mappa
                        </button>
                      )}
                      <UnitMenu
                        label={u.kind === "pontile" ? "Pontile" : u.kind === "banchina" ? "Banchina" : "Posti"}
                        items={[
                          u.sectionId && { label: "Nome e tipo", onClick: () => toggle("rename") },
                          u.berths.length > 0 && { label: "Disposizione dei posti", onClick: () => toggle("arrange") },
                          hasPlan && u.berths.length > 0 && { label: "Gira la prua delle barche", onClick: () => toggle("bow") },
                          { label: "Aggiungi posti qui", onClick: () => setAdd({ sectionId: u.sectionId }) },
                          u.sectionId && { label: "Rendi darsena a sé", onClick: () => toggle("split") },
                        ]}
                      />
                    </span>
                  </div>
                  {open && (
                    <div className="relative mb-3 rounded-md border border-line-soft bg-paper p-3 pr-11">
                      <button
                        type="button"
                        className="absolute top-2 right-2 rounded-md p-1.5 text-muted hover:bg-line-soft hover:text-ink"
                        aria-label="Chiudi"
                        title="Chiudi"
                        onClick={() => setUnitAction(null)}
                      >
                        <X size={18} aria-hidden="true" />
                      </button>
                      {open === "arrange" && <ArrangeForm pierId={pier.id} sectionId={u.sectionId} hasPlan={hasPlan} />}
                      {open === "rename" && u.sectionId && <RenameSectionForm sectionId={u.sectionId} label={u.label} kind={u.kind ?? "banchina"} onDone={() => setUnitAction(null)} />}
                      {open === "bow" && <BowForm pierId={pier.id} berthIds={u.berths.map((b) => b.id)} names={[u.title]} />}
                      {open === "split" && u.sectionId && <SplitSectionForm sectionId={u.sectionId} code={u.label.slice(0, 4).toUpperCase()} name={`${pier.name} ${u.label}`} />}
                    </div>
                  )}
                  {strip}
                </section>
              );
            })}

            {all.length > 0 && (
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legenda">
                {STATE_ORDER.filter((s) => all.some((b) => b.state === s)).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <i className={`inline-block h-3 w-3.5 rounded-sm border ${STATE_CELL[s]}`} aria-hidden="true" />
                    {STATE_LABEL[s]}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1.5">
                  <i className="inline-block h-3 w-3.5 rounded-sm ring-2 ring-buoy" aria-hidden="true" />
                  Scelto
                </span>
              </p>
            )}
          </div>

          {/* Colonna di modifica: il posto toccato, o i posti scelti tutti insieme. */}
          {all.length > 0 && (
            <aside ref={editorRef} className="scroll-mt-20 rounded-lg border border-line bg-white p-4 xl:sticky xl:top-4 xl:scroll-mt-4" aria-label="Modifica dei posti scelti">
              {selected.length === 0 ? (
                <div className="space-y-1.5">
                  <h3 className="text-[15px] font-semibold text-ink">Tocca un posto</h3>
                  <p className="text-sm text-muted">
                    Qui compaiono i suoi dati, da modificare subito. Tocca altri posti per modificarli tutti insieme; col mouse puoi anche tenere premuto e passare sui posti, e con Maiuscole premuto scegli tutti quelli tra due posti. Tasto destro (o dito tenuto premuto sul telefono) apre il menu delle azioni.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-ink">{selected.length === 1 ? `Posto ${selected[0].code}` : `${selected.length} posti scelti`}</h3>
                      {selected.length > 1 && <p className="text-sm text-muted">{pickedSummary(selected)}</p>}
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={clearPicked} aria-label="Togli la scelta">
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  {selected.length === 1 ? (
                    <BerthEditor key={`${selected[0].id}:${selected[0].lengthCm}x${selected[0].beamCm}:${selected[0].categoryId}`} berth={selected[0]} categories={categories} />
                  ) : (
                    <BulkEditForm key={selected.map((b) => `${b.id}:${b.lengthCm}x${b.beamCm}:${b.categoryId}`).join(",")} pierId={pier.id} berths={selected} categories={categories} />
                  )}
                  <div className="border-t border-line-soft pt-3">
                    <p className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Altre azioni</p>
                    <button type="button" className={action} onClick={() => setBulk("codes")}>
                      Cambia i codici…
                    </button>
                    <button type="button" className={action} onClick={() => setBulk("numbers")}>
                      Inverti la numerazione…
                    </button>
                    {hasPlan && (
                      <button type="button" className={action} onClick={() => setBulk("bow")}>
                        Gira la prua delle barche…
                      </button>
                    )}
                    {onShowMap && (
                      <button type="button" className={action} onClick={() => onShowMap(null)}>
                        Vedi sulla mappa
                      </button>
                    )}
                    <button type="button" className={`${action} !text-bad hover:!bg-bad-soft`} onClick={() => setBulk("delete")}>
                      Elimina…
                    </button>
                    {multi && (
                      <button type="button" className={action} onClick={() => setBulk("move")}>
                        Sposta in un&apos;altra banchina o pontile…
                      </button>
                    )}
                    <button type="button" className={action} onClick={() => setBulk("section")}>
                      Fanne una banchina o un pontile nuovo…
                    </button>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {tab === "pontile" && (
        <div className="max-w-3xl space-y-5 px-4 py-4">
          <section className="space-y-2">
            <h3 className="text-[15px] font-semibold text-ink">Nome e sigla</h3>
            <PierForm pier={pier} nextOrder={pier.sortOrder} others={piers.map((p) => ({ id: p.id, code: p.code, name: p.name }))} />
            <p className="text-xs text-muted">L&apos;ordine delle darsene si cambia anche trascinando ⠿ nell&apos;elenco: vale per mappa, elenchi e tariffe.</p>
          </section>

          <section className="flex flex-wrap items-center gap-3 rounded-md border border-line-soft p-3">
            <span className="flex-1 text-sm text-muted">
              Prezzi: <b className="text-ink">{pier.baseRate ? "usa la tariffa base" : "prezzi propri della darsena"}</b> (banchine e pontili possono avere i loro)
            </span>
            <Link href={`/tariffe?pontile=${pier.id}`} className="btn btn-secondary btn-sm">
              Apri in Tariffe
            </Link>
          </section>

          {!multi && all.length > 0 && (
            <details className="rounded-md border border-line-soft p-3">
              <summary className="cursor-pointer text-sm font-semibold text-ink">Disposizione dei posti</summary>
              <div className="mt-3">
                <ArrangeForm pierId={pier.id} sectionId={null} hasPlan={hasPlan} />
              </div>
            </details>
          )}

          {!multi && hasPlan && all.length > 0 && (
            <details className="rounded-md border border-line-soft p-3">
              <summary className="cursor-pointer text-sm font-semibold text-ink">Prua delle barche sulla mappa</summary>
              <div className="mt-3">
                <BowForm pierId={pier.id} berthIds={all.map((b) => b.id)} names={[pier.name]} />
              </div>
            </details>
          )}



          <section className="space-y-3 rounded-md border border-bad/25 p-3">
            <h3 className="text-[15px] font-semibold text-ink">Unire o eliminare la darsena</h3>
            {piers.length > 1 && (
              <Form action={mergePierInto} className="space-y-3">
                <input type="hidden" name="pierId" value={pier.id} />
                <p className="text-sm text-muted">
                  Banchine, pontili e posti di {pier.name} passano alla darsena scelta con codici, misure e contratti, e {pier.name} sparisce dagli elenchi.
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-56 flex-1">
                    <SelectField
                      name="targetId"
                      label="Unisci a"
                      options={piers.filter((p) => p.id !== pier.id).map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }))}
                    />
                  </div>
                  <Submit variant="secondary">Unisci</Submit>
                </div>
                <FormMessage />
              </Form>
            )}
            {confirmDelete ? (
              <DeleteConfirm pierId={pier.id} name={pier.name} count={all.length} onCancel={() => setConfirmDelete(false)} />
            ) : (
              <button type="button" className="btn btn-secondary btn-sm border-bad/40 text-bad" onClick={() => setConfirmDelete(true)}>
                Elimina la darsena…
              </button>
            )}
          </section>
        </div>
      )}

      {/* Sul telefono e sui tablet la colonna di modifica sta sotto i posti: una barra in basso la richiama. */}
      {tab === "posti" && selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-40 flex justify-center px-4 lg:bottom-4 lg:left-60 xl:hidden">
          <div className="flex items-center gap-2 rounded-xl bg-deep px-3 py-2 text-white shadow-2xl">
            <span className="text-sm font-semibold tabular-nums">{selected.length === 1 ? `Posto ${selected[0].code}` : `${selected.length} posti scelti`}</span>
            <button
              type="button"
              className="btn btn-sm border-white/25 bg-white/10 text-white hover:bg-white/20"
              onClick={() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            >
              Modifica
            </button>
            <button type="button" className="btn btn-sm border-white/25 bg-white/5 text-white hover:bg-white/15" onClick={clearPicked} aria-label="Togli la scelta">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {menu && selected.length > 0 && (
        <BerthMenu x={menu.x} y={menu.y} title={selected.length === 1 ? `Posto ${selected[0].code}` : `${selected.length} posti scelti`} onClose={() => setMenu(null)}>
          <MenuItem onClick={() => pickFromMenu(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))}>
            Modifica
          </MenuItem>
          <MenuItem onClick={() => pickFromMenu(() => setBulk("codes"))}>
            Cambia i codici…
          </MenuItem>
          <MenuItem onClick={() => pickFromMenu(() => setBulk("numbers"))}>
            Inverti la numerazione…
          </MenuItem>
          {hasPlan && (
            <MenuItem onClick={() => pickFromMenu(() => setBulk("bow"))}>
              Gira la prua delle barche…
            </MenuItem>
          )}
          {onShowMap && (
            <MenuItem onClick={() => pickFromMenu(() => onShowMap?.(null))}>
            Vedi sulla mappa
          </MenuItem>
          )}
          {multi && (
            <MenuItem onClick={() => pickFromMenu(() => setBulk("move"))}>
            Sposta in un&apos;altra banchina o pontile…
          </MenuItem>
          )}
          <MenuItem onClick={() => pickFromMenu(() => setBulk("section"))}>
            Fanne una banchina o un pontile nuovo…
          </MenuItem>
          <MenuItem onClick={() => pickFromMenu(clearPicked)}>
            Togli la scelta
          </MenuItem>
          <MenuItem danger onClick={() => pickFromMenu(() => setBulk("delete"))}>
            Elimina…
          </MenuItem>
        </BerthMenu>
      )}

      {bulk && selected.length > 0 && (
        <Drawer
          title={
            { codes: "Cambia i codici", numbers: "Inverti la numerazione", bow: "Gira la prua delle barche", move: "Sposta in un'altra banchina o pontile", section: "Nuova banchina o pontile con i posti scelti", delete: "Elimina i posti scelti" }[bulk]
          }
          subtitle={`${selected.length === 1 ? "1 posto" : `${selected.length} posti`}: ${pickedSummary(selected)}`}
          onClose={() => setBulk(null)}
        >
          {bulk === "codes" && <BulkCodesForm pierId={pier.id} berths={selected} prefix={commonPrefix(selected, pier.code)} />}
          {bulk === "section" && <BulkSectionForm pierId={pier.id} berths={selected} />}
          {bulk === "numbers" &&
            (sameUnit ? (
              <NumberingForm pierId={pier.id} hasPlan={hasPlan} scopes={[{ label: "I posti scelti", berthIds: selected.map((b) => b.id) }]} />
            ) : (
              <p className="text-sm text-bad">I posti scelti sono in banchine o pontili diversi: la numerazione si gira una struttura per volta.</p>
            ))}
          {bulk === "bow" && <BowForm pierId={pier.id} berthIds={selected.map((b) => b.id)} names={bowNames(selected)} />}
          {bulk === "move" && (
            <MoveToSectionForm pierId={pier.id} berths={selected} sections={pier.sections} onDone={() => setBulk(null)} />
          )}
          {bulk === "delete" && <BulkDeleteForm pierId={pier.id} berths={selected} />}
        </Drawer>
      )}
    </section>
  );
}

type BerthGestures = {
  onDown: (e: PointerEvent, b: ManagerBerth) => void;
  onMove: (e: PointerEvent) => void;
  onEnter: (e: PointerEvent, b: ManagerBerth) => void;
  onContext: (e: MouseEvent, b: ManagerBerth) => void;
};

/** Menu delle azioni sui posti scelti, accanto al punto toccato (tasto destro o dito tenuto premuto). */
function BerthMenu({ x, y, title, onClose, children }: { x: number; y: number; title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const closeRef = useRef(onClose);
  const armed = useRef(false);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const close = () => closeRef.current();
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
    }
    el?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: Event) => ref.current && !ref.current.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [x, y]);
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title}
      className="fixed z-50 w-64 rounded-lg border border-line bg-card p-1 shadow-2xl"
      style={pos}
      onContextMenu={(e) => e.preventDefault()}
      // Aperto tenendo premuto col dito, il menu compare sotto il dito: il rilascio non deve scegliere una voce.
      // Una voce vale solo se la si preme dopo l'apertura (o da tastiera, detail 0).
      onPointerDownCapture={() => (armed.current = true)}
      onClickCapture={(e) => {
        if (!armed.current && e.detail !== 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <p className="px-3 pt-1.5 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
      {children}
    </div>
  );
}

function MenuItem({ children, onClick, danger, disabled }: { children: React.ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-line-soft disabled:opacity-50 ${danger ? "text-bad" : "text-ink"}`}
    >
      {children}
    </button>
  );
}

function Chip({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-full border border-sea/30 bg-card px-2.5 py-0.5 text-sm text-sea-dark hover:bg-white disabled:opacity-40 disabled:hover:bg-card"
    >
      {children}
    </button>
  );
}

/** Menu dei comandi di un tratto (o dei posti di un pontile senza tratti): un pulsante, la lista sotto; si chiude toccando fuori. */
function UnitMenu({ label, items }: { label: string; items: (false | null | "" | undefined | { label: string; onClick: () => void; danger?: boolean })[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: globalThis.MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const list = items.filter((x): x is { label: string; onClick: () => void; danger?: boolean } => Boolean(x));
  if (list.length === 0) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn btn-secondary btn-sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {label} <Ellipsis size={16} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute top-full right-0 z-30 mt-1.5 w-60 rounded-lg border border-line bg-card p-1 shadow-xl">
          {list.map((item) => (
            <MenuItem
              key={item.label}
              danger={item.danger}
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              {item.label}
            </MenuItem>
          ))}
        </div>
      )}
    </div>
  );
}

// Larghezza delle celle dei posti (px): si allargano fino a CELL_MAX per riempire la riga; sotto CELL_MIN il modulo scorre di lato.
const CELL_MIN = 46;
const CELL_MAX = 64;
const GAP = 4;

// Larghezza disponibile del riquadro (si aggiorna quando cambia lo schermo).
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// Primo e ultimo codice di un gruppo di posti (R23–R33), per riconoscere i pezzi di un pontile andato a capo.
/**
 * Posti come sono in porto, modulo per modulo (le parti staccate riconosciute sulla pianta): sopra il lato sinistro,
 * sotto il destro, dalla radice alla testata. Le celle si allargano per riempire la riga; se il modulo è più lungo dello
 * schermo va a capo a blocchi (niente barra di scorrimento), e ogni blocco tiene insieme i due lati, uno di fronte all'altro.
 */
function BerthStrip({
  berths,
  picked,
  found,
  onBerth,
  gestures,
  pierId,
  sectionId,
  moduleNames,
}: {
  berths: ManagerBerth[];
  picked: Set<string>;
  found: string | null;
  onBerth: (e: MouseEvent, b: ManagerBerth) => void;
  gestures: BerthGestures;
  pierId: string;
  sectionId: string | null;
  moduleNames: Record<string, string>;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [renaming, setRenaming] = useState<number | null>(null);
  if (berths.length === 0) return <p className="text-sm text-muted">Nessun posto in questo tratto.</p>;
  const groups = stripModules(berths);
  const many = groups.length > 1;
  let n = 0;

  return (
    <div ref={ref} className="space-y-4">
      {groups.map((g) => {
        // Colonne per riga: quante ne stanno larghe almeno CELL_MIN; oltre si va a capo. Le celle riempiono la riga (al massimo CELL_MAX).
        const perRow = width ? Math.max(1, Math.floor((width + GAP) / (CELL_MIN + GAP))) : g.span;
        const cols = Math.min(g.span, perRow);
        const cell = width ? Math.min(CELL_MAX, Math.floor((width + GAP) / cols) - GAP) : CELL_MIN;
        const blocks = Array.from({ length: Math.ceil(g.span / cols) }, (_, i) => i);
        const sides = new Set(g.berths.map((b) => b.side));
        const index = g.module === null ? 0 : ++n;
        const named = g.module === null ? "" : (moduleNames[moduleKey(pierId, sectionId, g.module)] ?? "");
        const label = g.module === null ? "Non ancora sulla pianta" : named || `Modulo ${index}`;
        return (
          <div key={g.module ?? "fuori"} className={many ? "rounded-md border border-line-soft bg-paper/60 p-2" : undefined}>
            {many && (
              <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted">
                <span>
                  <span className="font-semibold text-ink">{label}</span> · {g.berths.length} {g.berths.length === 1 ? "posto" : "posti"} ·{" "}
                  {moduleCodes(g.berths)}
                </span>
                {g.module !== null && renaming !== g.module && (
                  <button type="button" className="link inline-flex items-center gap-1" onClick={() => setRenaming(g.module)}>
                    <Pencil size={12} aria-hidden="true" /> {named ? "Rinomina" : "Dai un nome"}
                  </button>
                )}
              </div>
            )}
            {many && g.module !== null && renaming === g.module && (
              <div className="mb-2 rounded-md border border-line-soft bg-card p-2">
                <ModuleNameForm pierId={pierId} module={g.module} berthIds={g.berths.map((b) => b.id)} name={named} onDone={() => setRenaming(null)} />
              </div>
            )}
            <div className="space-y-2">
              {blocks.map((block) => (
              <div
                key={block}
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${cols}, ${cell}px)`,
                  gridTemplateRows: sides.size === 2 ? "auto auto" : "auto",
                }}
              >
                {g.berths.map((b) => {
                  const column = g.columns.get(b.id)!;
                  if (Math.floor(column / cols) !== block) return null;
                  const on = picked.has(b.id);
                  const row = b.side === "dx" && sides.size === 2 ? 2 : 1;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      data-berth={b.id}
                      onClick={(e) => onBerth(e, b)}
                      onPointerDown={(e) => gestures.onDown(e, b)}
                      onPointerMove={gestures.onMove}
                      onPointerEnter={(e) => gestures.onEnter(e, b)}
                      onContextMenu={(e) => gestures.onContext(e, b)}
                      aria-pressed={on}
                      title={`${b.code} · ${STATE_LABEL[b.state]}${b.occupant ? ` · ${b.occupant.boatName}` : ""}`}
                      style={{ gridColumn: (column % cols) + 1, gridRow: row }}
                      className={`relative flex h-10 min-w-0 touch-manipulation items-center justify-center overflow-hidden rounded-md border px-0.5 text-[13px] select-none [-webkit-touch-callout:none] font-semibold tabular-nums transition hover:-translate-y-px hover:shadow ${STATE_CELL[b.state]} ${
                        on ? "ring-[3px] ring-buoy ring-offset-1" : ""
                      } ${found === b.id ? "animate-pulse ring-2 ring-buoy ring-offset-2" : ""}`}
                    >
                      {b.code}
                    </button>
                  );
                })}
              </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DeleteConfirm({ pierId, name, count, onCancel }: { pierId: string; name: string; count: number; onCancel: () => void }) {
  const [typed, setTyped] = useState("");
  const ok = typed.trim().toLocaleLowerCase("it") === name.trim().toLocaleLowerCase("it");
  return (
    <Form action={deletePier} className="space-y-2 rounded-md border border-bad/30 bg-bad-soft p-3 text-sm text-bad">
      <input type="hidden" name="pierId" value={pierId} />
      <p className="font-semibold">
        Eliminare «{name}»{count > 0 ? ` con i suoi ${count === 1 ? "posto" : `${count} posti`}` : ""}?
      </p>
      <p>Se un posto ha contratti la darsena non si può eliminare. Per confermare scrivi il nome della darsena.</p>
      <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={name} aria-label="Scrivi il nome della darsena per confermare" />
      <div className="flex flex-wrap items-center gap-2">
        <Submit variant="danger" disabled={!ok}>
          Elimina definitivamente
        </Submit>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Annulla
        </button>
        <FormMessage />
      </div>
    </Form>
  );
}
