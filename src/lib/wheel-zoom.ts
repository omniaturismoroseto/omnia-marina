// Quanto ingrandisce la mappa un evento della rotellina (Ctrl + rotellina, o trackpad «pizzicato»).

/** Un passo della rotellina del mouse ingrandisce di circa il 20%. */
const WHEEL_STEP = 1.2;
/** Pixel di uno scatto della rotellina, come lo riportano quasi tutti i browser. */
const NOTCH_PX = 100;
/** Il trackpad pizzicato manda tanti eventi con spostamenti piccoli: lì la sensibilità resta alta. */
const PINCH_SPEED = 0.01;
const PINCH_MAX_PX = 30;

/**
 * Fattore d'ingrandimento (> 1 ingrandisce) per un evento `wheel`. `deltaMode`: 0 pixel, 1 righe, 2 pagine.
 * Uno scatto della rotellina vale sempre al massimo un passo, anche se il browser lo riporta grande.
 */
export function wheelZoomFactor(deltaY: number, deltaMode: number, ctrlKey: boolean): number {
  if (deltaY === 0) return 1;
  const px = deltaMode === 1 ? deltaY * 40 : deltaMode === 2 ? deltaY * 800 : deltaY;
  if (ctrlKey && deltaMode === 0 && Math.abs(px) < PINCH_MAX_PX) return Math.exp(-px * PINCH_SPEED);
  const notches = Math.min(Math.abs(px) / NOTCH_PX, 1);
  return Math.pow(WHEEL_STEP, Math.sign(-px) * notches);
}
