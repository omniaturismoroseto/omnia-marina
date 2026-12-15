"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "@/components/icons";
import { shrinkPhoto } from "@/lib/shrink-photo";

/**
 * Foto facoltativa di un modulo (segnalazioni, messaggi ai diportisti): sul telefono si scatta o si sceglie dalla galleria, si riduce
 * nel browser e parte con il modulo nel campo «photo». `resetKey` cambia dopo l'invio per svuotarla.
 */
export function PhotoField({ resetKey = 0, label = "Foto della segnalazione" }: { resetKey?: number; label?: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function clear() {
    if (field.current) field.current.value = "";
    if (picker.current) picker.current.value = "";
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
  }

  // Dopo l'invio riuscito il modulo riparte vuoto.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- svuota la foto quando il modulo è stato inviato
    clear();
  }, [resetKey]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await shrinkPhoto(file);
      const ready = new File([blob], "foto.jpg", { type: "image/jpeg" });
      const transfer = new DataTransfer();
      transfer.items.add(ready);
      if (field.current) field.current.files = transfer.files;
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Foto non leggibile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <input ref={field} type="file" name="photo" className="hidden" tabIndex={-1} aria-hidden="true" />
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={label}
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      {preview ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- anteprima locale, non un'immagine del sito */}
          <img src={preview} alt={label} className="h-20 w-28 rounded-md border border-line object-cover" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>
            <Trash2 size={16} aria-hidden="true" />
            Togli la foto
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => picker.current?.click()}>
          <Camera size={18} aria-hidden="true" />
          {busy ? "Preparo la foto…" : "Aggiungi una foto"}
        </button>
      )}
      {error && (
        <p role="alert" className="field-error mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
