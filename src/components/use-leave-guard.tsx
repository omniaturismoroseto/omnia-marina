"use client";

import { useEffect } from "react";

export const LEAVE_MESSAGE = "Ci sono modifiche non salvate: uscendo andranno perse. Uscire lo stesso?";

/** Chiede conferma prima di lasciare modifiche non salvate (true = si può proseguire). */
export function confirmLeave(dirty: boolean) {
  return !dirty || window.confirm(LEAVE_MESSAGE);
}

/**
 * Con modifiche non salvate chiede conferma prima di uscire: chiudendo o ricaricando la pagina (avviso del browser) e
 * cliccando un collegamento dell'app (menu, linguette, «Guida»…) verso un'altra pagina. Se non si conferma si resta.
 */
export function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin) return;
      // Stessa pagina (solo un'ancora): non si esce.
      if (to.pathname === window.location.pathname && to.search === window.location.search) return;
      if (window.confirm(LEAVE_MESSAGE)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", warn);
    // In cattura, prima che il collegamento di Next.js cambi pagina.
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
}
