import Link from "next/link";
import { berthSizePx } from "@/lib/plan";
import { fitBerths, type FitResult } from "@/lib/plan-fit";
import { ServiceMarker } from "@/components/service-icon";
import { boatIcon, type BoatIcon } from "@/lib/boat-icons";
import type { Drawing } from "@/lib/plan-drawing";
import { pathOf, type PlanFeature } from "@/lib/plan-features";
import { PIER, SHAPE, WATER } from "@/lib/plan-style";
import { serviceTitle } from "@/lib/port-services";
import { STATE_LABEL } from "@/lib/berth-states";
import { ParkingMarks, type ParkingMark } from "./parking-marks";
import type { BerthState, BoardBerth } from "@/server/board";

/** Quello che serve per disegnare un posto: i dati della mappa ne hanno di più. */
export type PlanViewBerth = Pick<BoardBerth, "id" | "code" | "planX" | "planY" | "planAngle" | "lengthCm" | "beamCm" | "state" | "occupant"> & {
  // Testo del suggerimento al posto dello stato (es. «troppo piccolo»).
  note?: string;
};

// Colori della barca per stato: `line` (contorno, dettagli e codice) e `soft` (tinta chiara dello scafo da vicino); da lontano lo
// scafo è pieno di `line`. «Sagoma» (`ghost`) = barca assegnata ma non in porto: tinta chiara e contorno tratteggiato sempre.
export const BOAT: Record<BerthState, { line: string; soft: string; ghost?: boolean } | null> = {
  libero: null,
  fermo: null,
  occupato: { line: "#24497a", soft: "#dbe5f1" },
  partenza: { line: "#d4502a", soft: "#fbe2d8" },
  ritardo: { line: "#a93229", soft: "#f5d9d6" },
  atteso: { line: "#875400", soft: "#fbefd2", ghost: true },
  fuori: { line: "#24497a", soft: "#ffffff", ghost: true },
};

/** La barca vista dall'alto, nello stile della pianta nautica: scafo chiaro con contorno e dettagli nel colore dello stato. */
export function BoatMark({ icon, color, m }: { icon: BoatIcon; color: NonNullable<(typeof BOAT)[BerthState]>; m: number }) {
  const width = 0.1 * m;
  const dash = color.ghost ? `${0.35 * m} ${0.25 * m}` : undefined;
  const fillOf = (fill: "hull" | "deck" | "line" | "none") =>
    fill === "hull" ? color.soft : fill === "deck" ? "#ffffff" : fill === "line" ? color.line : "none";
  // Sempre con i dettagli, a qualunque ingrandimento (scelta dell'utente).
  return (
    <>
      <path d={icon.hull} fill={color.soft} stroke={color.line} strokeWidth={width} strokeDasharray={dash} strokeLinejoin="round" />
      {icon.parts.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={fillOf(p.fill)}
          stroke={p.weight > 0 ? color.line : "none"}
          strokeWidth={p.weight * width}
          strokeLinejoin="round"
          strokeLinecap={p.round ? "round" : undefined}
        />
      ))}
    </>
  );
}

// Aspetto del posto (lo specchio d'acqua) sotto la barca.
export function slotStyle(state: BerthState, mode: "foto" | "schema") {
  if (state === "libero") return { fill: mode === "foto" ? "#ffffff" : "#dff1e9", fillOpacity: mode === "foto" ? 0.75 : 1, stroke: "#1b6b4f", text: "#1b6b4f" };
  if (state === "fermo") return { fill: "#d9d6cc", fillOpacity: 0.9, stroke: "#8794a0", text: "#566876" };
  return mode === "foto"
    ? { fill: "#ffffff", fillOpacity: 0.18, stroke: "#ffffff", text: "#15243a" }
    : { fill: "#ffffff", fillOpacity: 0.55, stroke: "#b5c4ce", text: "#15243a" };
}

/** Bordo dei posti di una banchina dove le barche assegnate non ci stanno. */
const FULL = "#c0392b";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * I posti adattati alla banchina (`fitBerths`): quelli con una barca assegnata (contratto nel giorno mostrato, anche se la barca è
 * fuori) larghi quanto la barca più i parabordi, i liberi nel resto. Serve anche alla pagina per l'avviso delle banchine piene.
 */
export function fitPlanBerths(drawing: Drawing, berths: PlanViewBerth[], pxPerMeter: number): FitResult {
  return fitBerths(
    drawing.units,
    berths.flatMap((b) =>
      b.planX === null || b.planY === null
        ? []
        : [
            {
              id: b.id,
              x: b.planX,
              y: b.planY,
              angle: b.planAngle ?? 0,
              lengthCm: b.lengthCm,
              beamCm: b.beamCm,
              boat: BOAT[b.state] && b.occupant ? { lengthCm: b.occupant.boatLengthCm, beamCm: b.occupant.boatBeamCm } : null,
            },
          ],
    ),
    pxPerMeter,
  );
}

/**
 * Il porto con i posti barca. `foto`: sopra la foto aerea; `schema`: disegno pulito con i pontili grigi.
 * In entrambi ogni posto mostra la barca che lo occupa, con le sue misure e la prua verso il pontile (ormeggio di prua),
 * allineata alla prua: barche lunghe e corte toccano tutte il pontile.
 */
export function PlanView({
  mode,
  berths,
  drawing,
  width,
  height,
  pxPerMeter,
  imageUrl,
  selectedId,
  hrefFor,
  onSelect,
  features,
  bounds,
  baseUrl,
  parking = [],
  selectedParkingId = null,
  onSelectParking,
}: {
  mode: "foto" | "schema";
  // Sfondo (terra, acqua, verde, edifici) e servizi, già nell'ordine di disegno.
  features: PlanFeature[];
  // Area mostrata nello schema: tutto il porto disegnato.
  bounds: { x: number; y: number; width: number; height: number };
  // Base disegnata (stessa inquadratura della foto): nello schema sostituisce il disegno automatico di terra e pontili.
  baseUrl: string | null;
  berths: PlanViewBerth[];
  drawing: Drawing;
  width: number;
  height: number;
  pxPerMeter: number;
  imageUrl: string;
  selectedId: string | null;
  // Con `hrefFor` ogni posto è un collegamento (pagina Mappa); con `onSelect` un pulsante (scelta del posto in un contratto).
  // I posti «fermo» non si possono scegliere.
  hrefFor?: (berthId: string) => string;
  onSelect?: (berthId: string) => void;
  /** Posti auto sulla pianta; con `onSelectParking` si scelgono (es. nel contratto). */
  parking?: ParkingMark[];
  selectedParkingId?: string | null;
  onSelectParking?: (parkingId: string) => void;
}) {
  const view = mode === "schema" && !baseUrl ? bounds : { x: 0, y: 0, width, height };
  // Unità di disegno proporzionata all'area mostrata: spessori e testi non dipendono dalla risoluzione della foto.
  const u = Math.max(view.width, view.height) / 1000;
  const m = pxPerMeter;
  const markerSize = clamp(11 * u, 1.5 * m, 8 * m);
  const fit = fitPlanBerths(drawing, berths, m);

  return (
    <svg
      viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
      className="block h-auto w-full"
      role="group"
      aria-label={mode === "schema" ? "Schema del porto con i posti barca" : "Pianta del porto con i posti barca"}
    >
      {mode === "foto" ? (
        <image href={imageUrl} width={width} height={height} />
      ) : baseUrl ? (
        <image href={baseUrl} width={width} height={height} preserveAspectRatio="none" />
      ) : (
        <>
          <rect x={view.x} y={view.y} width={view.width} height={view.height} fill={WATER} />
          {features.map((f) =>
            f.kind === "servizio" ? null : (
              <path key={f.id} d={pathOf(f.points)} strokeLinejoin="round" strokeWidth={0.15 * m} {...SHAPE[f.kind]}>
                {f.name && <title>{f.name}</title>}
              </path>
            ),
          )}
          {drawing.piers.map((p) => (
            <polygon
              key={p.id}
              points={p.outline.map((q) => `${q.x},${q.y}`).join(" ")}
              fill={PIER.fill}
              stroke={PIER.stroke}
              strokeWidth={0.12 * m}
              strokeLinejoin="round"
            />
          ))}
        </>
      )}

      {berths.map((b) => {
        if (b.planX === null || b.planY === null) return null;
        const place = fit.places.get(b.id);
        const x = place?.x ?? b.planX;
        const y = place?.y ?? b.planY;
        let { w, l } = berthSizePx(b, m);
        if (place?.alongside) l = place.alongPx;
        else if (place) w = place.alongPx;
        const full = fit.fullBerths.has(b.id);
        const slot = slotStyle(b.state, mode);
        const boat = BOAT[b.state];
        const o = b.occupant;
        // Lato del posto attaccato al pontile (+1 = y positiva del posto): lì va la prua.
        const pierSign = drawing.stern.get(b.id) ?? 1;
        const selected = b.id === selectedId;
        const label = `Posto ${b.code}: ${b.note ?? STATE_LABEL[b.state]}${o ? `, ${o.boatName}` : ""}${full ? " (le barche assegnate non stanno nella banchina)" : ""}`;

        // La barca vera: lunga e larga quanto dichiarato (un poco di sporgenza al massimo), con la prua al pontile.
        // Il disegno cambia con il tipo e con la lunghezza vera (piccola, media, grande).
        let boatShape: { icon: BoatIcon; y: number } | null = null;
        if (boat && o) {
          const bl = clamp((o.boatLengthCm / 100) * m, 2 * m, l * 1.1);
          const bw = clamp((o.boatBeamCm / 100) * m, 1 * m, w * 0.94);
          const bowGap = Math.min(0.4 * m, l * 0.04);
          boatShape = { icon: boatIcon(o.boatType, o.boatLengthCm / 100, bl, bw), y: pierSign * (l / 2 - bowGap - bl / 2) };
        }
        const textColor = boatShape && boat ? boat.line : slot.text;
        // Il codice sta al centro della barca (che è spostata verso il pontile), altrimenti al centro del posto.
        const angle = ((b.planAngle ?? 0) * Math.PI) / 180;
        const shift = boatShape?.y ?? 0;
        const tx = x - Math.sin(angle) * shift;
        const ty = y + Math.cos(angle) * shift;
        // Il codice si scrive lungo il posto (nel verso della barca), girato in modo da leggersi da sinistra a destra.
        const fontSize = clamp(Math.min(w * 0.62, (l * 0.7) / (0.62 * Math.max(2, b.code.length))), 0.5 * m, 2.2 * m);
        let textAngle = (b.planAngle ?? 0) + 90;
        textAngle = ((((textAngle + 180) % 360) + 360) % 360) - 180;
        if (textAngle >= 90) textAngle -= 180;
        else if (textAngle <= -90) textAngle += 180;

        const content = (
          <>
            <title>{label}</title>
            <g transform={`translate(${x} ${y}) rotate(${b.planAngle ?? 0})`}>
              {selected && (
                <rect x={-w / 2 - 0.35 * m} y={-l / 2 - 0.35 * m} width={w + 0.7 * m} height={l + 0.7 * m} rx={0.3 * m} fill="none" stroke="#15243a" strokeWidth={0.3 * m} />
              )}
              <rect
                x={-w / 2}
                y={-l / 2}
                width={w}
                height={l}
                rx={0.12 * m}
                fill={b.state === "fermo" ? "url(#plan-fermo)" : slot.fill}
                fillOpacity={slot.fillOpacity}
                stroke={full ? FULL : slot.stroke}
                strokeWidth={(full ? 0.2 : 0.08) * m}
              />
              {boatShape && boat && (
                <g transform={`translate(0 ${boatShape.y}) scale(1 ${-pierSign})`}>
                  <BoatMark icon={boatShape.icon} color={boat} m={m} />
                </g>
              )}
            </g>
            <text
              x={tx}
              y={ty}
              transform={`rotate(${textAngle} ${tx} ${ty})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={fontSize}
              fontWeight={600}
              fill={textColor}
              // Sulla barca il codice ha un alone bianco: si legge sui dettagli da vicino e sulla sagoma piena da lontano.
              stroke={boatShape ? "#ffffff" : undefined}
              strokeWidth={boatShape ? fontSize * 0.22 : undefined}
              strokeLinejoin="round"
              paintOrder="stroke"
              pointerEvents="none"
            >
              {b.code}
            </text>
          </>
        );
        if (onSelect) {
          const choosable = b.state !== "fermo";
          return (
            <g
              key={b.id}
              role="button"
              tabIndex={choosable ? 0 : -1}
              aria-label={label}
              aria-pressed={selected}
              aria-disabled={!choosable}
              className={choosable ? "cursor-pointer focus:outline-none" : "cursor-not-allowed"}
              onClick={choosable ? () => onSelect(b.id) : undefined}
              onKeyDown={
                choosable
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(b.id);
                      }
                    }
                  : undefined
              }
            >
              {content}
            </g>
          );
        }
        return (
          <Link key={b.id} href={hrefFor?.(b.id) ?? "#"} aria-label={label} aria-current={selected ? "true" : undefined}>
            {content}
          </Link>
        );
      })}

      <ParkingMarks spaces={parking} pxPerMeter={m} selectedId={selectedParkingId} onSelect={onSelectParking} />

      {features.map((f) =>
        f.kind === "servizio" && f.service ? (
          <g key={f.id}>
            <title>{serviceTitle(f.service, f.name)}</title>
            <ServiceMarker service={f.service} x={f.points[0].x} y={f.points[0].y} r={markerSize} />
          </g>
        ) : null,
      )}


      <defs>
        <pattern id="plan-fermo" width={0.8 * m} height={0.8 * m} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={0.8 * m} height={0.8 * m} fill="#e4e1d8" />
          <rect width={0.25 * m} height={0.8 * m} fill="#b9b4a6" />
        </pattern>
      </defs>
    </svg>
  );
}
