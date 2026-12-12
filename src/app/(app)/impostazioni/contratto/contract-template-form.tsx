"use client";

import { useRef, useState } from "react";
import { Field, Form, FormMessage, Submit } from "@/components/form";
import { useLeaveGuard } from "@/components/use-leave-guard";
import { TEMPLATE_FIELDS, defaultContractTemplate, unknownFields } from "@/lib/contract-template";
import { saveContractTemplate } from "@/server/settings-actions";

const GROUPS = [...new Set(TEMPLATE_FIELDS.map((f) => f.group))];

/**
 * Tutto il contratto come un testo: i pulsanti dei campi li inseriscono dove sta il cursore. «Ripristina il modello» rimette il
 * contratto originale dell'app.
 */
export function ContractTemplateForm({ template, signTenant, signLessor }: { template: string; signTenant: string; signLessor: string }) {
  const [text, setText] = useState(template);
  const [saved, setSaved] = useState(template);
  const ref = useRef<HTMLTextAreaElement>(null);
  useLeaveGuard(text !== saved);
  const unknown = unknownFields(text);

  function insert(field: string, block: boolean) {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    // Un riquadro va su una riga sua.
    let piece = `{${field}}`;
    if (block) {
      if (start > 0 && text[start - 1] !== "\n") piece = `\n${piece}`;
      if (text[end] !== undefined && text[end] !== "\n") piece = `${piece}\n`;
    }
    const next = text.slice(0, start) + piece + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + piece.length, start + piece.length);
    });
  }

  return (
    <Form action={saveContractTemplate} className="space-y-4" onSuccess={() => setSaved(text)}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <label htmlFor="contract-template" className="label">
            Testo del contratto
          </label>
          <textarea
            id="contract-template"
            ref={ref}
            name="contractTemplate"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={30}
            spellCheck
            className="input font-mono text-[13px] leading-relaxed"
          />
          {unknown.length > 0 && (
            <p className="mt-1 text-sm text-warn">
              Campi che l&apos;app non conosce (si stampano come sono scritti): {unknown.map((k) => `{${k}}`).join(", ")}.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <button
              type="button"
              className="link"
              onClick={() => {
                if (window.confirm("Sostituire tutto il testo con il contratto modello dell'app?")) setText(defaultContractTemplate());
              }}
            >
              Ripristina il modello
            </button>
            {text !== saved && (
              <button type="button" className="link" onClick={() => setText(saved)}>
                Annulla le modifiche non salvate
              </button>
            )}
          </div>
        </div>
        <aside className="space-y-3 text-sm">
          <div>
            <p className="label">Inserisci un dato</p>
            <p className="hint">Tocca un campo: entra dove sta il cursore. Nella stampa diventa il dato di ogni contratto.</p>
          </div>
          {GROUPS.map((group) => (
            <div key={group}>
              <p className="text-xs font-semibold tracking-wider text-muted uppercase">{group}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {TEMPLATE_FIELDS.filter((f) => f.group === group).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    title={f.label}
                    className="rounded border border-line bg-white px-1.5 py-0.5 font-mono text-xs hover:border-sea hover:text-sea"
                    onClick={() => insert(f.key, Boolean(f.block))}
                  >
                    {`{${f.key}}`}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="rounded-md border border-line bg-white p-3">
            <p className="font-medium">Come si scrive</p>
            <ul className="mt-1 list-none space-y-1 text-muted">
              <li>
                <code># </code> a inizio riga: titolo al centro, in maiuscolo
              </li>
              <li>
                <code>## </code> a inizio riga: riga al centro in grassetto
              </li>
              <li>
                <code>4)</code> a inizio riga: articolo, con il numero in grassetto
              </li>
              <li>
                <code>- </code> a inizio riga: voce di un elenco
              </li>
              <li>
                <code>**testo**</code>: grassetto
              </li>
              <li>riga vuota: un po&apos; di spazio</li>
              <li>I dati del contratto e gli importi si stampano in grassetto da soli.</li>
            </ul>
          </div>
        </aside>
      </div>
      <div className="grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
        <Field name="signTenant" label="Sotto la firma del cliente" defaultValue={signTenant} maxLength={200} />
        <Field name="signLessor" label="Sotto la firma del porto" defaultValue={signLessor} maxLength={200} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Submit>Salva il contratto</Submit>
        <FormMessage />
      </div>
    </Form>
  );
}
