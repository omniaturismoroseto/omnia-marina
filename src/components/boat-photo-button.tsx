"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Trash2 } from "@/components/icons";
import { shrinkPhoto as prepare } from "@/lib/shrink-photo";

/** Pulsanti per caricare (o scattare) e togliere la foto della barca. */
export function BoatPhotoButton({
  boatId,
  hasPhoto,
  variant = "full",
}: {
  boatId: string;
  hasPhoto: boolean;
  // full: pulsanti nella scheda barca; overlay: sopra l'immagine; link: piccolo collegamento sotto il nome
  variant?: "full" | "overlay" | "link";
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(method: "POST" | "DELETE", body?: Blob) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/barche/${boatId}/foto`, { method, body, headers: body ? { "Content-Type": "image/jpeg" } : undefined });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!response.ok || !data?.ok) throw new Error(data?.message ?? "Operazione non riuscita. Riprova.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operazione non riuscita. Riprova.");
    } finally {
      setBusy(false);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      await send("POST", await prepare(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operazione non riuscita. Riprova.");
      setBusy(false);
    }
  }

  const label = busy ? "Caricamento…" : hasPhoto ? "Cambia foto" : "Aggiungi foto";
  return (
    <div className={variant === "overlay" ? "contents" : variant === "link" ? "" : "space-y-2"}>
      {/* Sul telefono il selettore propone sia la fotocamera sia la galleria. */}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Foto della barca"
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {variant === "link" ? (
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="link mt-1 inline-flex cursor-pointer items-center gap-1 text-[13px] disabled:opacity-60">
          <ImageUp size={14} aria-hidden="true" />
          {label}
        </button>
      ) : variant === "overlay" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="absolute right-2 bottom-2 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-card/95 px-3 text-xs font-medium text-ink shadow-sm hover:bg-white disabled:opacity-60"
        >
          <ImageUp size={15} aria-hidden="true" />
          {label}
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`btn ${hasPhoto ? "btn-secondary" : "btn-primary"}`} disabled={busy} onClick={() => input.current?.click()}>
            <ImageUp size={16} aria-hidden="true" />
            {label}
          </button>
          {hasPhoto && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Togliere la foto? Al suo posto comparirà la sagoma del tipo di barca.")) void send("DELETE");
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
              Togli la foto
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className={`rounded-md bg-bad-soft px-3 py-2 text-sm text-bad ${variant === "overlay" ? "absolute inset-x-2 top-12" : variant === "link" ? "mt-1" : ""}`}>
          {error}
        </p>
      )}
    </div>
  );
}
