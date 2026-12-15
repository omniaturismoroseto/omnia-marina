// Solo nel browser: riduce una foto (anche dalla fotocamera del telefono) prima di inviarla. Usata per barche e segnalazioni.

// La foto si riduce nel browser prima dell'invio: lato lungo 1600 px in JPEG, così pesa poche centinaia di kB
// anche quando arriva dalla fotocamera del telefono.
const MAX_SIDE = 1600;

export async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("Il file scelto non è una foto leggibile (usa JPEG o PNG).");
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Il browser non riesce a elaborare la foto.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Il browser non riesce a elaborare la foto.");
  return blob;
}
