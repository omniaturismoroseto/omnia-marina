"use client";

import { useEffect, useRef, useState } from "react";
import { ActionButton, Field, Form, FormMessage, SelectField, Submit, TextareaField } from "@/components/form";
import { itemHasPeriod, ITEM_KINDS, SERVICE_ITEM_KIND, SERVICE_VAT_RATES } from "@/lib/contract-items";
import { annualEnd, formatDate, isValidISODate } from "@/lib/dates";
import { formatMoney, moneyInput } from "@/lib/format";
import { CONTRACT_ITEM_LABEL } from "@/lib/labels";
import type { ListExtra } from "@/server/list-extras";
import type { PlanMapData } from "@/server/plan-map";
import { registerMovement } from "@/server/dock-actions";
import { ParkingPicker } from "../parking-picker";
import {
  activateContractAction,
  addContractItemAction,
  cancelContractAction,
  removeContractItemAction,
  revertToDraftAction,
  updateContractMeta,
} from "@/server/contract-actions";

/**
 * Domanda dopo aver salvato o attivato un contratto che è già cominciato: la barca è già in porto? Con «Sì» registra subito
 * l'arrivo (niente secondo passaggio in banchina); se il contratto è iniziato prima di oggi si sceglie il giorno dell'arrivo:
 * quello di inizio del contratto o un altro. «No» chiude la domanda e la barca resta attesa. Si apre da sola come finestra
 * sopra la scheda, appena il contratto è attivato.
 */
export function ArrivalQuestion({ contractId, startDate, today }: { contractId: string; startDate: string; today: string }) {
  const [hidden, setHidden] = useState(false);
  const [when, setWhen] = useState<"inizio" | "altro">("inizio");
  const [other, setOther] = useState(today);
  const past = startDate < today;
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = () => {
    dialogRef.current?.close();
    setHidden(true);
    // Ricaricando la pagina la domanda non torna.
    const url = new URL(window.location.href);
    url.searchParams.delete("attivato");
    url.searchParams.delete("buco");
    window.history.replaceState(null, "", url);
  };
  if (hidden) return null;
  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none rounded-lg bg-card p-5 shadow-xl backdrop:bg-ink/40"
      aria-label="La barca è già arrivata in porto?"
    >
      <Form action={registerMovement} onSuccess={close} className="space-y-3">
        <input type="hidden" name="contractId" value={contractId} />
        <input type="hidden" name="kind" value="arrivo" />
        {past && <input type="hidden" name="arrivedOn" value={when === "inizio" ? startDate : other} />}
        <h2 className="text-lg font-semibold text-ink">La barca è già arrivata in porto?</h2>
        <p className="text-sm text-muted">
          Se è già qui registro subito l&apos;arrivo, così non serve farlo dopo dalla banchina. Se non è ancora arrivata resta «attesa».
        </p>
        {past && (
          <fieldset className="space-y-2 text-sm">
            <legend className="mb-1 font-medium text-ink">Quando è arrivata?</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="when" checked={when === "inizio"} onChange={() => setWhen("inizio")} />
              Il giorno di inizio del contratto ({formatDate(startDate)})
            </label>
            <label className="flex flex-wrap items-center gap-2">
              <input type="radio" name="when" checked={when === "altro"} onChange={() => setWhen("altro")} />
              Un altro giorno:
              <input
                type="date"
                className="input w-auto py-1"
                aria-label="Giorno dell'arrivo"
                min={startDate}
                max={today}
                value={other}
                onChange={(e) => {
                  setOther(e.target.value);
                  setWhen("altro");
                }}
              />
            </label>
          </fieldset>
        )}
        <FormMessage />
        <div className="flex flex-wrap gap-2">
          <Submit>{past ? "Sì, registra l'arrivo" : "Sì, è arrivata oggi"}</Submit>
          <button type="button" className="btn btn-secondary" onClick={close}>
            No, non è ancora arrivata
          </button>
        </div>
      </Form>
    </dialog>
  );
}

export function ActivateForm({ contractId, firstDueDate }: { contractId: string; firstDueDate: string }) {
  const [instalments, setInstalments] = useState(1);
  return (
    <Form action={activateContractAction} className="space-y-3">
      <input type="hidden" name="contractId" value={contractId} />
      <SelectField
        name="instalments"
        label="Numero di rate"
        value={String(instalments)}
        onChange={(e) => setInstalments(Number(e.target.value))}
        options={[1, 2, 3, 4, 6, 12].map((n) => ({ value: String(n), label: n === 1 ? "Unica soluzione" : `${n} rate` }))}
      />
      <Field name="firstDueDate" label={instalments === 1 ? "Scadenza del pagamento" : "Scadenza della prima rata"} type="date" defaultValue={firstDueDate} required />
      {instalments > 1 ? (
        <SelectField
          name="everyMonths"
          label="Cadenza"
          defaultValue="1"
          options={[1, 2, 3, 4, 6].map((n) => ({ value: String(n), label: n === 1 ? "Ogni mese" : `Ogni ${n} mesi` }))}
        />
      ) : (
        <input type="hidden" name="everyMonths" value="1" />
      )}
      <FormMessage />
      <Submit className="w-full">Attiva il contratto</Submit>
    </Form>
  );
}

export function CancelContractButton({ contractId, draft }: { contractId: string; draft: boolean }) {
  return (
    <ActionButton
      action={cancelContractAction}
      fields={{ contractId }}
      variant="danger"
      size="sm"
      confirm={draft ? "Annullare questa bozza?" : "Annullando il contratto il posto torna libero e gli addebiti non ancora incassati vengono annullati. Confermi?"}
    >
      {draft ? "Annulla la bozza" : "Annulla il contratto"}
    </ActionButton>
  );
}

export function RevertToDraftButton({ contractId, number }: { contractId: string; number: string }) {
  return (
    <ActionButton
      action={revertToDraftAction}
      fields={{ contractId }}
      variant="secondary"
      size="sm"
      confirm={`Riportare il contratto ${number} in bozza? Perderà il numero ${number} e gli addebiti non ancora incassati; il posto tornerà libero. Se ${number} non è l'ultimo numero dell'anno resterà un buco nella numerazione, che verrà ripreso dal primo contratto attivato.`}
    >
      Torna in bozza
    </ActionButton>
  );
}

export function ContractMetaForm({ contractId, signedOn, notes }: { contractId: string; signedOn: string | null; notes: string | null }) {
  return (
    <Form action={updateContractMeta} className="space-y-3">
      <input type="hidden" name="contractId" value={contractId} />
      <Field name="signedOn" label="Firmato il" type="date" defaultValue={signedOn ?? ""} />
      <TextareaField name="notes" label="Note" defaultValue={notes ?? ""} rows={3} />
      <FormMessage />
      <Submit variant="secondary" size="sm">
        Salva
      </Submit>
    </Form>
  );
}

const VAT_OPTIONS = SERVICE_VAT_RATES.map((r) => ({ value: String(r), label: r === 0 ? "Senza IVA (cauzione)" : `${r}%` }));

export function AddContractItemForm({
  contractId,
  startDate,
  endDate,
  active,
  listExtras,
  annualDefault,
  map = null,
}: {
  contractId: string;
  // Mappa del porto, per scegliere il posto auto dalla mappa.
  map?: PlanMapData | null;
  startDate: string;
  endDate: string;
  active: boolean;
  // Contratto annuale: gli spazi nascono con «Annuale» spuntato.
  annualDefault: boolean;
  // Servizi e cauzioni del listino in vigore all'inizio del contratto: sceglierne uno compila voce e importo.
  listExtras: ListExtra[];
}) {
  const [kind, setKind] = useState<(typeof ITEM_KINDS)[number]>("auto_coperto");
  const [picked, setPicked] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [vatRate, setVatRate] = useState("22");
  const [annual, setAnnual] = useState(annualDefault);
  const [from, setFrom] = useState(startDate);
  const [to, setTo] = useState(annualDefault ? annualEnd(startDate) : endDate);
  const [parking, setParking] = useState("");
  const period = itemHasPeriod(kind);

  function changeFrom(value: string) {
    setFrom(value);
    if (annual && isValidISODate(value)) setTo(annualEnd(value));
  }

  function changeAnnual(on: boolean) {
    setAnnual(on);
    if (on && isValidISODate(from)) setTo(annualEnd(from));
  }

  function pick(extraId: string) {
    setPicked(extraId);
    const extra = listExtras.find((e) => e.id === extraId);
    if (!extra) return;
    setKind(extra.itemKind ?? SERVICE_ITEM_KIND);
    setAmount(moneyInput(extra.amountCents));
    setDescription(extra.itemKind ? "" : extra.name);
    setVatRate(String(extra.vatRate));
  }

  function reset() {
    setKind("auto_coperto");
    setPicked("");
    setAmount("");
    setDescription("");
    setVatRate("22");
    setAnnual(annualDefault);
    setFrom(startDate);
    setTo(annualDefault ? annualEnd(startDate) : endDate);
    setParking("");
  }

  // Dopo un salvataggio riuscito il modulo si svuota: anche le scelte tornano quelle iniziali.
  return (
    <div onReset={reset}>
      <Form action={addContractItemAction} resetOnSuccess className="space-y-3">
        <input type="hidden" name="contractId" value={contractId} />
        {listExtras.length > 0 && (
          <SelectField
            name="fromList"
            label="Dal listino"
            value={picked}
            onChange={(e) => pick(e.target.value)}
            placeholder="Scegli un servizio o una cauzione…"
            options={listExtras.map((e) => ({ value: e.id, label: `${e.name} · ${formatMoney(e.amountCents)}${e.vatRate === 0 ? " (senza IVA)" : ""}` }))}
            hint="Compila voce e importo con il prezzo del listino; puoi sempre cambiarli."
          />
        )}
        <SelectField
          name="kind"
          label="Voce"
          value={kind}
          onChange={(e) => setKind(e.target.value as (typeof ITEM_KINDS)[number])}
          options={ITEM_KINDS.map((k) => ({ value: k, label: CONTRACT_ITEM_LABEL[k] }))}
        />
        {kind === SERVICE_ITEM_KIND && (
          <div className="grid grid-cols-[minmax(0,1fr)_9rem] gap-3">
            <Field name="description" label="Descrizione" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Es. Cauzione badge" required />
            <SelectField name="vatRate" label="IVA" value={vatRate} onChange={(e) => setVatRate(e.target.value)} options={VAT_OPTIONS} />
          </div>
        )}
        {period && (
          <>
            {(kind === "auto_coperto" || kind === "auto_scoperto") && (
              // Il posto auto della mappa libero nel periodo (escluso questo contratto); senza posti auto, il numero a mano.
              <ParkingPicker
                key={kind}
                name="parkingSpaceId"
                covered={kind === "auto_coperto"}
                from={from}
                to={to}
                contractId={contractId}
                value={parking}
                onChange={setParking}
                map={map}
                fallback={<Field name="reference" label="Numero del posto auto" />}
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field name="startDate" label="Dal" type="date" value={from} onChange={(e) => changeFrom(e.target.value)} required />
              <Field name="endDate" label="Al" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} readOnly={annual} required />
            </div>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="annual" checked={annual} onChange={(e) => changeAnnual(e.target.checked)} />
              Annuale <span className="text-muted">(fino al 31 dicembre)</span>
            </label>
          </>
        )}
        <Field
          name="amount"
          label={kind === SERVICE_ITEM_KIND && vatRate === "0" ? "Importo" : "Importo (IVA inclusa)"}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="0,00"
          required
          hint={active ? "L'addebito nasce subito, con scadenza oggi." : "L'addebito nasce all'attivazione."}
        />
        <FormMessage />
        <Submit variant="secondary" size="sm">
          Aggiungi
        </Submit>
      </Form>
    </div>
  );
}

export function RemoveContractItemButton({ itemId }: { itemId: string }) {
  return (
    <ActionButton action={removeContractItemAction} fields={{ itemId }} variant="ghost" size="sm" confirm="Togliere questa voce dal contratto? L'addebito non ancora incassato viene annullato.">
      Togli
    </ActionButton>
  );
}
