// Simboli dei servizi disegnati apposta per la mappa (non ci sono tra le Material Symbols), nello stesso riquadro delle icone
// (viewBox 0 -960 960 960) e con la stessa interfaccia (`AppIcon`). Il cuore e il fulmine del DAE vengono dalle Material Symbols
// (Google, licenza Apache 2.0).
import type { ReactNode } from "react";
import type { AppIcon } from "@/components/icons";

function glyph(name: string, draw: (color: string) => ReactNode): AppIcon {
  const Icon: AppIcon = ({ size = 24, color = "currentColor", strokeWidth: _stroke, ...rest }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" width={size} height={size} fill={color} {...rest}>
      {draw(color)}
    </svg>
  );
  Icon.displayName = name;
  return Icon;
}

// Pezzi di disegno, in coordinate del riquadro (y da -960 a 0).
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** Scafo visto di fianco: coperta lunga w, alto h, prua a destra. */
const hull = (x: number, y: number, w: number, h: number) => `M${x} ${y}L${x + w} ${y}L${x + w - h * 0.9} ${y + h}L${x + h * 0.5} ${y + h}Z`;
const cabin = (x: number, y: number, w: number, h: number) => `M${x} ${y + h}L${x + w * 0.15} ${y}L${x + w} ${y}L${x + w} ${y + h}Z`;
/** Ruota e ingrandisce attorno al centro del riquadro. */
const around = (rotate: number, scale: number) => `translate(480 -480) rotate(${rotate}) scale(${scale}) translate(-480 480)`;

/** Croce piena da pronto soccorso. */
export const FirstAidGlyph = glyph("FirstAidGlyph", () => <path d="M355-850h250v245h245v250H605v245H355v-245H110v-250h245Z" />);

const ANCHOR =
  `${circle(480, -790, 62)}M480-728V-150M330-640H630M190-400Q210-150 480-150Q750-150 770-400` +
  "M130-350L190-410L250-360M710-360L770-410L830-350";

/** Due ancore incrociate (richiamo alla Capitaneria, non il suo stemma). */
export const CrossedAnchorsGlyph = glyph("CrossedAnchorsGlyph", (color) => (
  <g fill="none" stroke={color} strokeWidth={70} strokeLinecap="round" strokeLinejoin="round">
    <path d={ANCHOR} transform={around(-38, 0.9)} />
    <path d={ANCHOR} transform={around(38, 0.9)} />
  </g>
));

const HEART =
  "M458-144q-11-4-19-12l-53-49Q262-320 171-424.5T80-643q0-90 60.5-150.5T290-854q51 0 101 24.5t89 80.5q44-56 91-80.5t99-24.5q89 0 149.5 60.5T880-643q0 114-91 218.5T574-205l-53 49q-8 8-19 12t-22 4q-11 0-22-4Z";
const BOLT =
  "M360-360H217q-18 0-26.5-16t2.5-31l338-488q8-11 20-15t24 1q12 5 19 16t5 24l-39 309h176q19 0 27 17t-4 32L388-66q-8 10-20.5 13T344-55q-11-5-17.5-16T322-95l38-265Z";

/** Defibrillatore come il cartello DAE: cuore pieno con il fulmine bianco e una piccola croce. Va su sfondo bianco. */
export const DefibrillatorGlyph = glyph("DefibrillatorGlyph", () => (
  <>
    <path d={HEART} transform="translate(-45 50) translate(480 -480) scale(0.9) translate(-480 480)" />
    <path d={BOLT} fill="#ffffff" transform="translate(-45 20) translate(480 -480) scale(0.5) translate(-480 480)" />
    <path d="M355-850h250v245h245v250H605v245H355v-245H110v-250h245Z" transform="translate(300 -300) translate(480 -480) scale(0.32) translate(-480 480)" />
  </>
));

/** Barca sul carrello: porto a secco. */
export const BoatTrailerGlyph = glyph("BoatTrailerGlyph", () => (
  <path
    d={[hull(130, -640, 700, 170), cabin(330, -740, 300, 100), rect(150, -440, 560, 45), rect(690, -440, 40, 120), rect(640, -330, 200, 40), circle(320, -300, 80)].join("")}
  />
));

/** Barca appesa al travel lift: cantiere nautico. */
export const TravelLiftGlyph = glyph("TravelLiftGlyph", () => (
  <path
    d={[
      rect(120, -860, 60, 700),
      rect(780, -860, 60, 700),
      rect(120, -860, 720, 60),
      circle(150, -130, 55),
      circle(810, -130, 55),
      rect(300, -800, 30, 300),
      rect(630, -800, 30, 300),
      hull(220, -500, 520, 150),
      cabin(360, -600, 240, 100),
    ].join("")}
  />
));

/** Pallina da tennis con le cuciture. */
export const TennisBallGlyph = glyph("TennisBallGlyph", (color) => (
  <path
    d={`${circle(480, -480, 330)}M230-720Q400-480 230-240M730-720Q560-480 730-240`}
    fill="none"
    stroke={color}
    strokeWidth={65}
    strokeLinecap="round"
  />
));

const wave = (x: number, y: number, n: number) => `M${x} ${y}q55-55 110 0` + "t110 0".repeat(n - 1);
const wheel = (cx: number, cy: number) => <circle cx={cx} cy={cy} r={48} stroke="#ffffff" strokeWidth={22} />;

/** Scivolo di alaggio come il cartello delle rampe: auto che vara la barca col carrello in discesa verso l'acqua. Va su sfondo bianco. */
export const SlipwayGlyph = glyph("SlipwayGlyph", (color) => (
  <>
    <g transform="rotate(20 480 -480)">
      <path d="M70-412H890" fill="none" stroke={color} strokeWidth={38} strokeLinecap="round" />
      <path d="M80-470V-540L140-552L195-630H315L360-552L390-545V-470Z" />
      <path d="M215-605H300L330-555H180Z" fill="#ffffff" />
      <path d={[rect(385, -505, 40, 22), rect(415, -510, 370, 32), hull(400, -650, 440, 135), cabin(510, -725, 200, 75)].join("")} />
      {wheel(150, -460)}
      {wheel(320, -460)}
      {wheel(620, -460)}
    </g>
    <path d={`${wave(520, -270, 3)}${wave(410, -160, 4)}`} fill="none" stroke={color} strokeWidth={48} strokeLinecap="round" />
  </>
));

const SNAKE = "M455-790C390-860 300-800 335-720C370-640 610-650 625-560C640-470 560-425 500-405C390-370 390-285 480-270C575-255 570-195 470-185";

/** Farmacia: coppa di Igea con il serpente (disegno semplificato). Il bordo bianco stacca il serpente dalla coppa: va su sfondo bianco. */
export const PharmacyGlyph = glyph("PharmacyGlyph", (color) => (
  <g transform={around(0, 1.12)}>
    <path d="M140-600H820Q770-400 480-380Q190-400 140-600ZM455-400H505V-140Q560-130 650-85H310Q400-130 455-140Z" />
    <path d={SNAKE} fill="none" stroke="#ffffff" strokeWidth={130} strokeLinecap="round" />
    <path d={SNAKE} fill="none" stroke={color} strokeWidth={70} strokeLinecap="round" />
    <ellipse cx={470} cy={-790} rx={70} ry={48} transform="rotate(35 470 -790)" />
  </g>
));
