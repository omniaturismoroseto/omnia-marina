import type { KeyboardEvent, ReactNode } from "react";

/** Posto auto da disegnare sulla pianta (in pixel della foto, come i posti barca). */
export interface ParkingMark {
  id: string;
  code: string;
  x: number;
  y: number;
  /** Gradi; a 0° il lato lungo è verticale. */
  angle: number;
  lengthCm: number;
  widthCm: number;
  covered: boolean;
  /** libero, occupato (assegnato a un contratto), fermo (fuori servizio o non sceglibile). */
  state: "libero" | "occupato" | "fermo";
  /** Testo del suggerimento (es. a chi è assegnato). */
  note?: string;
}

// Colori dei posti auto: grigio ardesia, per distinguerli a colpo d'occhio dai posti barca (verdi e blu).
const STYLE = {
  libero: { fill: "#eef1f4", stroke: "#4f5f6f", text: "#33414f" },
  // Assegnato: posto chiaro con dentro un'auto scura vista dall'alto (`CarTop`).
  occupato: { fill: "#eef1f4", stroke: "#4f5f6f", text: "#33414f" },
  fermo: { fill: "#dcd9d0", stroke: "#8794a0", text: "#566876" },
} as const;

const CAR = "#4f5f6f";
const CAR_GLASS = "#c9d2dc";

/** Auto vista dall'alto, centrata in (0, 0), muso verso y negativa: lunga `l`, larga `w` (unità della pianta). */
function CarTop({ w, l }: { w: number; l: number }) {
  const r = Math.min(w, l) * 0.26;
  const top = -l / 2;
  const bottom = l / 2;
  const side = w / 2;
  return (
    <>
      <rect x={-side} y={top} width={w} height={l} rx={r} fill={CAR} />
      {/* parabrezza */}
      <path
        d={`M${-side + w * 0.1} ${top + l * 0.32}Q0 ${top + l * 0.24} ${side - w * 0.1} ${top + l * 0.32}L${side - w * 0.18} ${top + l * 0.49}H${-side + w * 0.18}Z`}
        fill={CAR_GLASS}
      />
      {/* lunotto */}
      <path
        d={`M${-side + w * 0.18} ${bottom - l * 0.35}H${side - w * 0.18}L${side - w * 0.12} ${bottom - l * 0.21}Q0 ${bottom - l * 0.15} ${-side + w * 0.12} ${bottom - l * 0.21}Z`}
        fill={CAR_GLASS}
      />
      {/* tetto */}
      <rect x={-side + w * 0.19} y={top + l * 0.51} width={w * 0.62} height={l * 0.33} rx={w * 0.12} fill={CAR} stroke={CAR_GLASS} strokeWidth={w * 0.035} />
    </>
  );
}

/**
 * I posti auto sulla pianta: un rettangolo alla misura vera con il codice scritto lungo il posto, tratteggiato se scoperto; quelli
 * assegnati hanno dentro un'auto scura vista dall'alto e il codice in fondo. Con `onSelect` i posti non fermi si scelgono con un clic o con Invio.
 */
export function ParkingMarks({
  spaces,
  pxPerMeter,
  selectedId = null,
  onSelect,
}: {
  spaces: ParkingMark[];
  pxPerMeter: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const m = pxPerMeter;
  return (
    <>
      {spaces.map((s) => {
        const w = (s.widthCm / 100) * m;
        const l = (s.lengthCm / 100) * m;
        const style = STYLE[s.state];
        const selected = s.id === selectedId;
        const label = `Posto auto ${s.code} (${s.covered ? "coperto" : "scoperto"}): ${s.note ?? (s.state === "libero" ? "libero" : s.state === "occupato" ? "assegnato" : "non disponibile")}`;
        let textAngle = s.angle + 90;
        textAngle = ((((textAngle + 180) % 360) + 360) % 360) - 180;
        if (textAngle >= 90) textAngle -= 180;
        else if (textAngle <= -90) textAngle += 180;
        const taken = s.state === "occupato";
        // Con l'auto il codice va in fondo al posto, dritto rispetto al lato corto.
        const carL = l * 0.7;
        const carW = Math.min(w * 0.72, carL * 0.48);
        const carY = -l / 2 + l * 0.04 + carL / 2;
        const codeAt = l / 2 - (l - (carY + carL / 2 + l / 2)) / 2;
        const rad = (s.angle * Math.PI) / 180;
        const tx = taken ? s.x - Math.sin(rad) * codeAt : s.x;
        const ty = taken ? s.y + Math.cos(rad) * codeAt : s.y;
        if (taken) {
          textAngle = ((((s.angle + 180) % 360) + 360) % 360) - 180;
          if (textAngle >= 90) textAngle -= 180;
          else if (textAngle <= -90) textAngle += 180;
        }
        const fontSize = taken
          ? Math.min(w * 0.8 / (0.62 * Math.max(2, s.code.length)), (l - carL) * 0.55)
          : Math.max(0.4 * m, Math.min(w * 0.6, (l * 0.75) / (0.62 * Math.max(2, s.code.length))));
        const body: ReactNode = (
          <>
            <title>{label}</title>
            <g transform={`translate(${s.x} ${s.y}) rotate(${s.angle})`}>
              {selected && (
                <rect x={-w / 2 - 0.3 * m} y={-l / 2 - 0.3 * m} width={w + 0.6 * m} height={l + 0.6 * m} rx={0.3 * m} fill="none" stroke="#15243a" strokeWidth={0.25 * m} />
              )}
              <rect
                x={-w / 2}
                y={-l / 2}
                width={w}
                height={l}
                rx={0.15 * m}
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth={0.08 * m}
                strokeDasharray={s.covered ? undefined : `${0.3 * m} ${0.2 * m}`}
              />
              {taken && (
                <g transform={`translate(0 ${carY})`}>
                  <CarTop w={carW} l={carL} />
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
              fill={style.text}
              pointerEvents="none"
            >
              {s.code}
            </text>
          </>
        );
        if (!onSelect) return <g key={s.id}>{body}</g>;
        const choosable = s.state !== "fermo";
        const choose = () => choosable && onSelect(s.id);
        return (
          <g
            key={s.id}
            role="button"
            tabIndex={choosable ? 0 : -1}
            aria-label={label}
            aria-pressed={selected}
            aria-disabled={!choosable}
            className={choosable ? "cursor-pointer focus:outline-none" : "cursor-not-allowed"}
            onClick={choose}
            onKeyDown={(e: KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                choose();
              }
            }}
          >
            {body}
          </g>
        );
      })}
    </>
  );
}
