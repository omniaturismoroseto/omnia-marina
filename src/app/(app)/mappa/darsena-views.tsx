import Link from "next/link";
import { boatIcon } from "@/lib/boat-icons";
import { STATE_LABEL } from "@/lib/berth-states";
import { chunkStructure, darsenaStructures } from "@/lib/darsena-layout";
import type { BoardBerth, BoardPier } from "@/server/board";
import { BOAT, BoatMark, slotStyle } from "./plan-view";

// Viste della Mappa per darsena: «Pontili» (ogni banchina o pontile disegnato dritto, barche sopra e sotto alla loro misura) e
// «Riquadri» (un riquadro grande per posto, con codice, barca e nome). Si tocca un posto come sulla mappa.

/** Unità del disegno per metro: le barche restano in proporzione tra loro. */
const K = 6;
/** Larghezza di una colonna (un posto) e posti per riga prima di andare a capo. */
const CW = 30;
const PER_ROW = 8;
const BAR = 9;
const LABEL = 14;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const slotLength = (b: BoardBerth) => clamp((b.lengthCm / 100) * K, 30, 96);
// Larghezza del posto in proporzione a quella vera, senza toccare i vicini.
const slotWidth = (b: BoardBerth) => clamp((b.beamCm / 100) * K * 1.05, 14, CW - 3);

function labelOf(b: BoardBerth) {
  return `Posto ${b.code}: ${STATE_LABEL[b.state]}${b.occupant ? `, ${b.occupant.boatName}` : ""}`;
}

/** Un posto disegnato dritto: specchio d'acqua, barca con la prua verso la barra, codice dalla parte dell'acqua. */
function Slot({ b, cx, barY, up, href, selected }: { b: BoardBerth; cx: number; barY: number; up: boolean; href: string; selected: boolean }) {
  const len = slotLength(b);
  const w = slotWidth(b);
  // `up`: il posto sta sopra la barra (si allunga verso l'alto).
  const y0 = up ? barY - len : barY;
  const slot = slotStyle(b.state, "schema");
  const color = BOAT[b.state];
  const o = b.occupant;
  let boat = null;
  if (color && o) {
    const bl = clamp((o.boatLengthCm / 100) * K, 2 * K, len * 1.05);
    const bw = clamp((o.boatBeamCm / 100) * K, K, w * 0.94);
    const gap = 1.2;
    // L'icona ha la prua verso le y negative: sopra la barra va girata (prua in basso, verso la barra).
    const cy = up ? barY - gap - bl / 2 : barY + gap + bl / 2;
    boat = (
      <g transform={`translate(${cx} ${cy}) scale(1 ${up ? -1 : 1})`}>
        <BoatMark icon={boatIcon(o.boatType, o.boatLengthCm / 100, bl, bw)} color={color} m={K} />
      </g>
    );
  }
  const ty = up ? y0 - 4 : y0 + len + 11;
  return (
    <Link href={href} scroll={false} aria-label={labelOf(b)} aria-current={selected ? "true" : undefined}>
      <title>{labelOf(b)}</title>
      {selected && <rect x={cx - w / 2 - 2.5} y={y0 - 2.5} width={w + 5} height={len + 5} rx={3} fill="none" stroke="#15243a" strokeWidth={1.8} />}
      <rect
        x={cx - w / 2}
        y={y0}
        width={w}
        height={len}
        rx={2}
        fill={b.state === "fermo" ? "#d9d6cc" : slot.fill}
        fillOpacity={slot.fillOpacity}
        stroke={slot.stroke}
        strokeWidth={0.6}
      />
      {boat}
      <text x={cx} y={ty} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="#15243a">
        {b.code}
      </text>
    </Link>
  );
}

function StructureStrip({
  top,
  bottom,
  quay,
  hrefFor,
  selectedId,
}: {
  top: BoardBerth[];
  bottom: BoardBerth[];
  quay: boolean;
  hrefFor: (id: string) => string;
  selectedId: string | null;
}) {
  const cols = Math.max(top.length, bottom.length, 1);
  const topH = top.length ? Math.max(...top.map(slotLength)) + LABEL : 0;
  const bottomH = bottom.length ? Math.max(...bottom.map(slotLength)) + LABEL : 0;
  const barY = quay ? BAR : topH + 2;
  const height = barY + (quay ? 0 : BAR) + bottomH + 4;
  const width = cols * CW + 8;
  const below = quay ? barY : barY + BAR;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="block h-auto w-full"
      style={{ maxWidth: width * 1.8 }}
      role="group"
      aria-label="Posti"
    >
      <rect x={quay ? 0 : 2} y={quay ? 0 : barY} width={quay ? width : width - 4} height={BAR} rx={quay ? 0 : 2} fill={quay ? "#d9d3c6" : "#b8b2a6"} />
      {top.map((b, i) => (
        <Slot key={b.id} b={b} cx={4 + CW * i + CW / 2} barY={barY} up href={hrefFor(b.id)} selected={b.id === selectedId} />
      ))}
      {bottom.map((b, i) => (
        <Slot key={b.id} b={b} cx={4 + CW * i + CW / 2} barY={below} up={false} href={hrefFor(b.id)} selected={b.id === selectedId} />
      ))}
    </svg>
  );
}

/** Vista «Pontili»: per ogni banchina o pontile della darsena una barra dritta con i posti sopra e sotto. */
export function PiersView({ pier, hrefFor, selectedId }: { pier: BoardPier; hrefFor: (id: string) => string; selectedId: string | null }) {
  const structures = darsenaStructures(pier);
  return (
    <div className="space-y-4">
      {structures.map((s) => {
        const free = [...s.top, ...s.bottom].filter((b) => b.state === "libero").length;
        return (
          <section key={s.id} className="card p-3 sm:p-4">
            <h3 className="mb-2 flex items-baseline justify-between gap-2 font-semibold text-ink">
              {s.name}
              <span className="text-sm font-normal text-muted">
                {free} liber{free === 1 ? "o" : "i"} su {s.top.length + s.bottom.length}
              </span>
            </h3>
            <div className="space-y-3">
              {chunkStructure(s, PER_ROW).map((c, i) => (
                <StructureStrip key={i} top={c.top} bottom={c.bottom} quay={s.quay} hrefFor={hrefFor} selectedId={selectedId} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** La barca piccola del riquadro, sempre in piedi (prua in alto) e in proporzione: lunghezza fissa, larghezza dalla barca. */
function TileBoat({ b }: { b: BoardBerth }) {
  const color = BOAT[b.state];
  const o = b.occupant;
  if (!color || !o) {
    const slot = slotStyle(b.state, "schema");
    return (
      <svg viewBox="-10 -16 20 32" className="h-10 w-7" aria-hidden="true">
        <rect x={-6} y={-14} width={12} height={28} rx={1.5} fill={b.state === "fermo" ? "#d9d6cc" : slot.fill} stroke={slot.stroke} strokeWidth={0.8} />
      </svg>
    );
  }
  const L = 28;
  const B = clamp((o.boatBeamCm / Math.max(1, o.boatLengthCm)) * L, 6, 16);
  return (
    <svg viewBox="-10 -16 20 32" className="h-10 w-7" aria-hidden="true">
      <BoatMark icon={boatIcon(o.boatType, o.boatLengthCm / 100, L, B)} color={color} m={2.4} />
    </svg>
  );
}

const TILE: Record<BoardBerth["state"], string> = {
  libero: "border-ok/60 bg-ok-soft",
  occupato: "border-sea-dark/70 bg-sea-soft",
  fuori: "border-sea/50 bg-card",
  atteso: "border-warn/60 bg-warn-soft",
  partenza: "border-buoy-dark/70 bg-[#fbe2d8]",
  ritardo: "border-bad/70 bg-bad-soft",
  fermo: "border-line bg-line-soft",
};

/** Vista «Riquadri»: un riquadro per posto con codice, disegno della barca e nome, per banchina o pontile. */
export function TilesView({ pier, hrefFor, selectedId }: { pier: BoardPier; hrefFor: (id: string) => string; selectedId: string | null }) {
  const structures = darsenaStructures(pier);
  return (
    <div className="space-y-4">
      {structures.map((s) => {
        // Nei riquadri l'ordine è quello dei numeri: un lato e poi l'altro si mescolano per posizione.
        const all = [...s.top, ...s.bottom].sort((a, b) => a.position - b.position || a.code.localeCompare(b.code, "it", { numeric: true }));
        return (
          <section key={s.id} className="card p-3 sm:p-4">
            <h3 className="mb-2 font-semibold text-ink">{s.name}</h3>
            <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-8">
              {all.map((b) => (
                <li key={b.id}>
                  <Link
                    href={hrefFor(b.id)}
                    scroll={false}
                    aria-label={labelOf(b)}
                    aria-current={b.id === selectedId ? "true" : undefined}
                    className={`flex h-full flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-center ${TILE[b.state]} ${
                      b.id === selectedId ? "ring-2 ring-ink ring-offset-1" : ""
                    }`}
                  >
                    <span className="text-sm font-bold text-ink">{b.code}</span>
                    <TileBoat b={b} />
                    <span className="line-clamp-2 w-full text-[11px] leading-tight break-words text-ink">
                      {b.occupant?.boatName ?? (b.state === "fermo" ? "Fuori servizio" : "Libero")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
