"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckboxField, Field, Form, FormMessage, SelectField, Submit, TextareaField } from "@/components/form";
import { STATE_LABEL } from "@/lib/berth-states";
import { contractNumberLabel } from "@/lib/contract-numbers";
import { formatDate } from "@/lib/dates";
import { metersInput } from "@/lib/format";
import { CONTRACT_TYPE_LABEL } from "@/lib/labels";
import { saveBerth } from "@/server/settings-actions";
import { STATE_CELL } from "./states";
import type { ManagerBerth, ManagerCategory } from "./types";

/** Dati di un posto nella colonna a destra della scheda del pontile: chi lo occupa oggi, misure, categoria, stato e note. */
export function BerthEditor({ berth, categories }: { berth: ManagerBerth; categories: ManagerCategory[] }) {
  const o = berth.occupant;
  // Scegliendo una categoria lunghezza e larghezza prendono le sue misure (si possono correggere prima di salvare).
  const [lengthText, setLengthText] = useState(metersInput(berth.lengthCm));
  const [beamText, setBeamText] = useState(metersInput(berth.beamCm));
  return (
    <div className="space-y-4">
      <div className={`rounded-md border px-3 py-2.5 text-sm ${STATE_CELL[berth.state]}`}>
        <p className="font-semibold">{STATE_LABEL[berth.state]}</p>
        {o ? (
          <>
            <p className="mt-1">
              <span className="font-medium">{o.boatName}</span> · {o.ownerName}
              {o.ownerPhone ? ` · ${o.ownerPhone}` : ""}
            </p>
            <p className="mt-0.5 opacity-90">
              {CONTRACT_TYPE_LABEL[o.type]} {contractNumberLabel(o.number)} · dal {formatDate(o.startDate)} al {formatDate(o.endDate)}
            </p>
            <Link href={`/contratti/${o.contractId}`} className="mt-1 inline-block font-medium underline underline-offset-2">
              Apri il contratto
            </Link>
          </>
        ) : berth.state === "libero" ? (
          <>
            <p className="mt-1 opacity-90">Nessun contratto in corso oggi.</p>
            <Link href={`/contratti/nuovo?posto=${berth.id}`} className="mt-1 inline-block font-medium underline underline-offset-2">
              Nuovo contratto su questo posto
            </Link>
          </>
        ) : (
          <p className="mt-1 opacity-90">{berth.notes ?? "Posto non disponibile."}</p>
        )}
      </div>

      <Form action={saveBerth} className="space-y-4">
        <input type="hidden" name="id" value={berth.id} />
        <input type="hidden" name="stay" value="1" />
        <input type="hidden" name="position" value={berth.position} />
        <div className="grid grid-cols-2 gap-3">
          {/* Con un contratto attivo il codice resta: il contratto lo legge dal posto e i contratti attivi non si modificano. */}
          {berth.activeContract ? (
            <div>
              <input type="hidden" name="code" value={berth.code} />
              <Field name="codeShown" label="Codice" value={berth.code} readOnly disabled hint={`Contratto attivo n. ${berth.activeContract}: il codice non si può cambiare. Per un nuovo codice serve un nuovo contratto.`} />
            </div>
          ) : (
            <Field name="code" label="Codice" defaultValue={berth.code} required />
          )}
          <SelectField
            name="status"
            label="Stato"
            defaultValue={berth.status}
            options={[
              { value: "attivo", label: "In servizio" },
              { value: "manutenzione", label: "In manutenzione" },
              { value: "fuori_servizio", label: "Fuori servizio" },
            ]}
          />
        </div>
        <SelectField
          name="categoryId"
          label="Categoria tariffaria"
          defaultValue={berth.categoryId ?? ""}
          placeholder="Nessuna"
          options={categories.map((c) => ({ value: c.id, label: c.label }))}
          onChange={(e) => {
            const c = categories.find((x) => x.id === e.target.value);
            if (!c) return;
            setLengthText(metersInput(c.maxLengthCm));
            setBeamText(metersInput(c.maxBeamCm));
          }}
          hint="Cambiandola, lunghezza e larghezza prendono le sue misure: puoi correggerle prima di salvare."
        />
        <div className="grid grid-cols-2 gap-3">
          <Field name="lengthCm" label="Lunghezza (m)" value={lengthText} onChange={(e) => setLengthText(e.target.value)} inputMode="decimal" required />
          <Field name="beamCm" label="Larghezza (m)" value={beamText} onChange={(e) => setBeamText(e.target.value)} inputMode="decimal" required />
          <Field name="draftCm" label="Fondale (m)" defaultValue={metersInput(berth.draftCm)} inputMode="decimal" />
          <SelectField
            name="side"
            label="Lato"
            defaultValue={berth.side}
            options={[
              { value: "sx", label: "Sinistro" },
              { value: "dx", label: "Destro" },
            ]}
          />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <CheckboxField name="hasWater" label="Acqua" defaultChecked={berth.hasWater} />
          <CheckboxField name="hasPower" label="Corrente" defaultChecked={berth.hasPower} />
        </div>
        <TextareaField name="notes" label="Note" defaultValue={berth.notes ?? ""} rows={2} hint="Es. motivo della manutenzione: compare sulla mappa." />
        <div className="flex flex-wrap items-center gap-3">
          <Submit>Salva</Submit>
          <FormMessage />
        </div>
      </Form>

    </div>
  );
}
