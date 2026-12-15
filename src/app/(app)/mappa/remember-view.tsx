"use client";

import { useEffect } from "react";
import { MAP_VIEW_COOKIE, type MapView } from "@/lib/darsena-layout";

/** Ricorda nel browser l'ultima vista scelta della Mappa (e la darsena), così alla prossima apertura riparte da lì. */
export function RememberView({ view, darsena }: { view: MapView; darsena: string | null }) {
  useEffect(() => {
    const year = 60 * 60 * 24 * 365;
    document.cookie = `${MAP_VIEW_COOKIE}=${view}; path=/mappa; max-age=${year}; samesite=lax`;
    if (darsena) document.cookie = `${MAP_VIEW_COOKIE}_darsena=${darsena}; path=/mappa; max-age=${year}; samesite=lax`;
  }, [view, darsena]);
  return null;
}
