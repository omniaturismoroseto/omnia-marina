"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionButton, CheckboxField, Field, Form, FormMessage, SelectField, Submit, TextareaField, useFormResult } from "@/components/form";
import { pierGroupKey } from "@/lib/pricing";
import { moneyInput } from "@/lib/format";
import { CONTRACT_APPROVAL_TEMPLATE, CONTRACT_FIELD_LABEL, CONTRACT_PARTS, CONTRACT_TERMS_TEMPLATE } from "@/lib/contract-texts";
import {
  addMember,
  changeMemberRole,
  changeOwnPassword,
  deleteBerth,
  deleteCategory,
  mergePierGroup,
  removeMember,
  resetMemberPassword,
  saveBerth,
  saveBoaterSettings,
  saveCategory,
  saveContractTexts,
  saveLegalTexts,
  saveMarina,
  savePier,
  type PierFormState,
} from "@/server/settings-actions";

const VAT_OPTIONS = [22, 10, 5, 4, 0].map((r) => ({ value: String(r), label: `${r}%` }));
const ROLE_OPTIONS = [
  { value: "banchina", label: "Operatore di banchina" },
  { value: "ufficio", label: "Ufficio" },
  { value: "admin", label: "Direzione" },
];

type Marina = Record<
  "name" | "legalName" | "vatNumber" | "fiscalCode" | "address" | "zip" | "city" | "province" | "phone" | "email" | "vhfChannel",
  string | null
> & { defaultVatRate: number; serviceFeeCents: number | null; wasteFeeCents: number | null; formerOwnerLabel: string };

export function MarinaForm({ marina }: { marina: Marina }) {
  return (
    <Form action={saveMarina} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field name="name" label="Nome del porto" defaultValue={marina.name ?? ""} required hint="Come compare nell'app." />
        <Field name="legalName" label="Ragione sociale" defaultValue={marina.legalName ?? ""} hint="Compare su contratti e informativa." />
        <Field name="vatNumber" label="Partita IVA" defaultValue={marina.vatNumber ?? ""} />
        <Field name="fiscalCode" label="Codice fiscale" defaultValue={marina.fiscalCode ?? ""} />
        <Field name="address" label="Indirizzo" defaultValue={marina.address ?? ""} />
        <Field name="zip" label="CAP" defaultValue={marina.zip ?? ""} />
        <Field name="city" label="Comune" defaultValue={marina.city ?? ""} />
        <Field name="province" label="Provincia" defaultValue={marina.province ?? ""} maxLength={2} />
        <Field name="phone" label="Telefono" type="tel" defaultValue={marina.phone ?? ""} />
        <Field name="email" label="Email" type="email" defaultValue={marina.email ?? ""} />
        <Field name="vhfChannel" label="Canale VHF" defaultValue={marina.vhfChannel ?? ""} placeholder="Es. 09" />
        <SelectField name="defaultVatRate" label="Aliquota IVA abituale" defaultValue={String(marina.defaultVatRate)} options={VAT_OPTIONS} />
        <Field
          name="serviceFeeCents"
          label="Spese di gestione comuni (€)"
          defaultValue={moneyInput(marina.serviceFeeCents)}
          inputMode="decimal"
          placeholder="Es. 150,00"
          hint="Proposte nei nuovi contratti annuali (art. 3)."
        />
        <Field
          name="wasteFeeCents"
          label="Quota rifiuti (€)"
          defaultValue={moneyInput(marina.wasteFeeCents)}
          inputMode="decimal"
          placeholder="Es. 40,00"
          hint="Proposta nei nuovi contratti annuali (art. 3)."
        />
        <Field
          name="formerOwnerLabel"
          label="Categoria dei clienti senza contratto"
          defaultValue={marina.formerOwnerLabel}
          required
          maxLength={40}
          hint="Nome della spunta per chi non ha più un contratto attivo, es. «Ex cliente»."
        />
      </div>
      <div className="flex items-center gap-3">
        <Submit>Salva</Submit>
        <FormMessage />
      </div>
    </Form>
  );
}

// Rimette nel campo il testo modello; si salva solo premendo "Salva i testi".
function RestoreTemplate({ field, text, label = "Usa il testo modello" }: { field: string; text: string; label?: string }) {
  return (
    <button
      type="button"
      className="link text-sm"
      onClick={(e) => {
        const el = e.currentTarget.form?.elements.namedItem(field);
        if ((el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) && (el.value.trim() === "" || window.confirm("Sostituire il testo attuale con il modello?")))
          el.value = text;
      }}
    >
      {label}
    </button>
  );
}

export function BoaterSettingsForm({
  officeHours,
  boaterInfo,
  coordinates,
  windAlertKnots,
  waveAlertM,
  windAlertAuto,
  alertZone,
  zoneNames,
  detectedZone,
  forecastEnabled,
}: {
  officeHours: string;
  boaterInfo: string;
  coordinates: string;
  windAlertKnots: number;
  waveAlertM: number;
  alertZone: string;
  // Zone di allerta dell'ultimo bollettino della Protezione Civile (vuoto se non raggiungibile) e quella trovata dal Comune.
  zoneNames: string[];
  detectedZone: string | null;
  // Previsioni Open-Meteo accese (abbonamento): solo allora servono le soglie di raffiche e onda.
  forecastEnabled: boolean;
  windAlertAuto: boolean;
}) {
  return (
    <Form action={saveBoaterSettings} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextareaField
          name="officeHours"
          label="Orari dell'ufficio"
          defaultValue={officeHours}
          rows={3}
          placeholder={"Lun-sab 8:30-12:30 e 15:00-18:00\nDomenica chiuso"}
        />
        <TextareaField
          name="boaterInfo"
          label="Informazioni per i diportisti"
          defaultValue={boaterInfo}
          rows={3}
          hint="Servizi, numeri utili, regole principali. Compare nell'area diportista."
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field
          name="coordinates"
          label="Posizione del porto"
          defaultValue={coordinates}
          placeholder="42.65890, 14.02560"
          hint="Serve a capire se burrasca e mare agitato del bollettino riguardano il porto. Su Google Maps: tasto destro (o tieni premuto) sul porto e copia i numeri."
          wrapperClassName="sm:col-span-2"
        />
        {forecastEnabled ? (
          <Field name="windAlertKnots" label="Avviso raffiche oltre (nodi)" defaultValue={String(windAlertKnots)} inputMode="numeric" hint="Burrasca (forza 8) sempre." />
        ) : (
          <input type="hidden" name="windAlertKnots" value={String(windAlertKnots)} />
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {forecastEnabled ? (
          <Field
            name="waveAlertM"
            label="Avviso onda oltre (m)"
            defaultValue={String(waveAlertM).replace(".", ",")}
            inputMode="decimal"
            hint="Onda significativa prevista. 2,5 m = mare molto mosso."
          />
        ) : (
          <input type="hidden" name="waveAlertM" value={String(waveAlertM)} />
        )}
        {zoneNames.length > 0 ? (
          <SelectField
            name="alertZone"
            label="Zona di allerta (Protezione Civile)"
            defaultValue={alertZone}
            placeholder={detectedZone ? `Dal Comune del porto: ${detectedZone}` : "Scegli la zona…"}
            options={zoneNames.map((z) => ({ value: z, label: z }))}
            hint={detectedZone ? "Lascia la prima voce per usare la zona del Comune." : "Il Comune del porto non è in nessuna zona: scegli quella giusta."}
            wrapperClassName="sm:col-span-2"
          />
        ) : (
          <>
            <input type="hidden" name="alertZone" value={alertZone} />
            <p className="text-sm text-muted sm:col-span-2">
              Zona di allerta della Protezione Civile: {alertZone || detectedZone || "non ancora individuata"}. L&apos;elenco delle zone non è raggiungibile in questo
              momento.
            </p>
          </>
        )}
      </div>
      <CheckboxField
        name="windAlertAuto"
        label="Invia l'avviso meteo da solo"
        defaultChecked={windAlertAuto}
        hint="Burrasca, tempesta o mare agitato vicino al porto, allerta arancione o rossa della Protezione Civile. Se spento, l'avviso compare in «Allerte» e lo invii tu con un clic. L'invio automatico richiede il controllo periodico (vedi la guida)."
      />
      <FormMessage />
      <Submit>Salva</Submit>
    </Form>
  );
}

export function LegalTextsForm({
  version,
  privacyText,
  contractTerms,
  contractApprovalText,
}: {
  version: string;
  privacyText: string;
  contractTerms: string;
  contractApprovalText: string;
}) {
  return (
    <Form action={saveLegalTexts} className="space-y-4">
      <Field
        name="privacyPolicyVersion"
        label="Versione dell'informativa"
        defaultValue={version}
        required
        wrapperClassName="max-w-40"
        hint="Aumentala quando cambi il testo."
      />
      <TextareaField
        name="privacyPolicyText"
        label="Informativa sul trattamento dei dati"
        defaultValue={privacyText}
        rows={14}
        hint={
          <>
            Puoi usare <code>{"{{titolare}}"}</code>, <code>{"{{indirizzo}}"}</code>, <code>{"{{email}}"}</code> e <code>{"{{porto}}"}</code>: vengono sostituiti con i dati del porto.
          </>
        }
      />
      <div>
        <TextareaField
          name="contractTerms"
          label="Condizioni del contratto (dall'articolo 4)"
          defaultValue={contractTerms}
          rows={14}
          hint="Gli articoli 1-3 (oggetto, canone, spese) li compone l'app con i dati del contratto. Ogni articolo inizia a capo con il suo numero, es. «5)»."
        />
        <RestoreTemplate field="contractTerms" text={CONTRACT_TERMS_TEMPLATE} />
      </div>
      <div>
        <TextareaField
          name="contractApprovalText"
          label="Approvazione specifica delle clausole (artt. 1341-1342 c.c.)"
          defaultValue={contractApprovalText}
          rows={5}
          hint="Stampata dopo le firme, con una seconda firma del cliente. Se cambi la numerazione degli articoli, aggiornala anche qui."
        />
        <RestoreTemplate field="contractApprovalText" text={CONTRACT_APPROVAL_TEMPLATE} />
      </div>
      <div className="flex items-center gap-3">
        <Submit>Salva i testi</Submit>
        <FormMessage />
      </div>
    </Form>
  );
}

/**
 * Testo del contratto stampato: titolo, apertura, paragrafo del Locatore, testi fissi degli articoli 1-3 e firme, con i campi tra
 * graffe che l'app riempie. I dati del contratto (cliente, barca, posto, periodi, importi) restano automatici.
 */
export function ContractTextsForm({ texts, summary }: { texts: Record<string, string>; summary: boolean }) {
  return (
    <Form action={saveContractTexts} className="space-y-4">
      {CONTRACT_PARTS.map((part) => (
        <div key={part.key}>
          {(() => {
            const hint = (
              <>
                {part.hint}
                {part.fields.length > 0 && (
                  <>
                    {" "}
                    Campi:{" "}
                    {part.fields.map((field, i) => (
                      <span key={field}>
                        {i > 0 && "; "}
                        <code>{`{${field}}`}</code> = {CONTRACT_FIELD_LABEL[field]}
                      </span>
                    ))}
                    .
                  </>
                )}
              </>
            );
            // Le parti di una riga (la riga tra le parti, le firme) in un campo semplice; le altre in un riquadro di testo.
            return part.rows === 1 ? (
              <Field name={part.key} label={part.label} defaultValue={texts[part.key] ?? part.text} hint={hint} maxLength={200} />
            ) : (
              <TextareaField name={part.key} label={part.label} defaultValue={texts[part.key] ?? part.text} rows={part.rows} hint={hint} />
            );
          })()}
          <RestoreTemplate field={part.key} text={part.text} label="Torna al testo predefinito" />
        </div>
      ))}
      <CheckboxField
        name="contractSummary"
        label="Riquadro «In sintesi» in testa al contratto"
        defaultChecked={summary}
        hint="Posto, unità, periodo, assicurazione, canone, spese, totale e rate in un riquadro prima del testo."
      />
      <div className="flex flex-wrap items-center gap-3">
        <Submit>Salva il testo del contratto</Submit>
        <FormMessage />
      </div>
    </Form>
  );
}

type PierRef = { id: string; code: string; name: string };

export function PierForm({ pier, nextOrder, others }: { pier?: PierRef & { sortOrder: number }; nextOrder: number; others: PierRef[] }) {
  // Avviso immediato mentre si scrive; al salvataggio il server chiede se unire o tenere separati.
  const [name, setName] = useState(pier?.name ?? "");
  const key = pierGroupKey(name);
  const same = key && (!pier || pierGroupKey(pier.name) !== key) ? others.filter((p) => p.id !== pier?.id && pierGroupKey(p.name) === key) : [];
  return (
    <Form action={savePier} resetOnSuccess={!pier} className="grid grid-cols-1 gap-3 sm:grid-cols-[6rem_1fr_7rem_auto] sm:items-end">
      {pier && <input type="hidden" name="id" value={pier.id} />}
      <Field name="code" label="Sigla" defaultValue={pier?.code ?? ""} maxLength={4} placeholder="A" required />
      <Field name="name" label="Nome" defaultValue={pier?.name ?? ""} placeholder="Darsena Rossa" required onChange={(e) => setName(e.target.value)} />
      <Field name="sortOrder" label="Ordine" defaultValue={pier?.sortOrder ?? nextOrder} inputMode="numeric" />
      <Submit variant={pier ? "secondary" : "primary"}>{pier ? "Salva" : "Aggiungi darsena"}</Submit>
      <div className="space-y-2 sm:col-span-4">
        <SameNameHint same={same} />
        <FormMessage />
        <SameNameChoice editing={Boolean(pier)} onReset={() => setName("")} />
      </div>
    </Form>
  );
}

// Mentre si scrive il nome; sparisce quando la domanda del server è già a schermo.
function SameNameHint({ same }: { same: PierRef[] }) {
  const { state } = useFormResult();
  if (same.length === 0 || (state as PierFormState)?.sameName?.length) return null;
  return (
    <p className="text-sm text-warn">
      Il nome è già usato da {same.map((p) => `${p.name} (sigla ${p.code})`).join(", ")}: al salvataggio potrai scegliere se unirli.
    </p>
  );
}

// Dopo la risposta «nome già usato»: unire al pontile esistente o tenerli separati.
function SameNameChoice({ editing, onReset }: { editing: boolean; onReset: () => void }) {
  const { state } = useFormResult();
  const matches = (state as PierFormState)?.sameName;
  // Un nuovo pontile salvato svuota il modulo: anche l'avviso sul nome riparte da zero.
  useEffect(() => {
    if (state?.ok && !editing) onReset();
    // Solo a ogni nuova risposta del server, non a ogni lettera scritta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  if (!matches?.length) return null;
  return (
    <div className="rounded-md border border-warn/30 bg-warn-soft p-3 text-sm">
      <p className="text-ink">
        {editing
          ? "Unendole, banchine, pontili e posti di questa darsena passano a quella scelta con codici, misure e contratti, e questa darsena sparisce."
          : "Una darsena sola è più semplice da gestire: banchine, pontili e posti nuovi li aggiungi a quella che c'è già."}{" "}
        Sulla mappa ogni parte resta una banchina o un pontile a sé. Tienile separate se ti serve distinguerle negli elenchi.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {editing ? (
          matches.map((p) => (
            <Submit key={p.id} name="sameName" value={`unisci:${p.id}`} size="sm">
              Unisci a {p.name} ({p.code}, {p.berths} posti)
            </Submit>
          ))
        ) : (
          <Submit name="sameName" value="esistente" size="sm">
            Usa {matches[0].name} ({matches[0].code})
          </Submit>
        )}
        <Submit name="sameName" value="separati" variant="secondary" size="sm">
          {editing ? "Tienile separate" : "Crea comunque una darsena nuova"}
        </Submit>
      </div>
    </div>
  );
}

export function MergePiersButton({ targetId, label, confirm }: { targetId: string; label: string; confirm: string }) {
  return (
    <ActionButton action={mergePierGroup} fields={{ targetId }} size="sm" confirm={confirm}>
      {label}
    </ActionButton>
  );
}

export interface BerthFormValues {
  id: string;
  code: string;
  categoryId: string | null;
  side: "sx" | "dx";
  position: number;
  length: string;
  beam: string;
  draft: string;
  hasWater: boolean;
  hasPower: boolean;
  status: string;
  notes: string | null;
}

export function BerthForm({ berth, categories }: { berth: BerthFormValues; categories: { id: string; label: string }[] }) {
  return (
    <Form action={saveBerth} className="card max-w-3xl space-y-4 p-4">
      <input type="hidden" name="id" value={berth.id} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field name="code" label="Codice" defaultValue={berth.code} required />
        <SelectField name="categoryId" label="Categoria tariffaria" defaultValue={berth.categoryId ?? ""} placeholder="Nessuna" options={categories.map((c) => ({ value: c.id, label: c.label }))} />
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
        <Field name="lengthCm" label="Lunghezza (m)" defaultValue={berth.length} inputMode="decimal" required />
        <Field name="beamCm" label="Larghezza (m)" defaultValue={berth.beam} inputMode="decimal" required />
        <Field name="draftCm" label="Fondale (m)" defaultValue={berth.draft} inputMode="decimal" />
        <SelectField
          name="side"
          label="Lato"
          defaultValue={berth.side}
          options={[
            { value: "sx", label: "Sinistro (sopra nella mappa)" },
            { value: "dx", label: "Destro (sotto nella mappa)" },
          ]}
        />
        <Field name="position" label="Posizione lungo la banchina o il pontile" defaultValue={berth.position} inputMode="numeric" hint="0 è il primo posto dalla radice." />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <CheckboxField name="hasWater" label="Acqua" defaultChecked={berth.hasWater} />
        <CheckboxField name="hasPower" label="Corrente" defaultChecked={berth.hasPower} />
      </div>
      <TextareaField name="notes" label="Note" defaultValue={berth.notes ?? ""} rows={2} hint="Es. motivo della manutenzione: compare sulla mappa." />
      <FormMessage />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Submit>Salva</Submit>
          <Link href="/impostazioni/pontili" className="btn btn-ghost">
            Annulla
          </Link>
        </div>
      </div>
    </Form>
  );
}

export function DeleteBerthButton({ berthId }: { berthId: string }) {
  return (
    <ActionButton action={deleteBerth} fields={{ berthId }} variant="danger" size="sm" confirm="Eliminare questo posto barca?">
      Elimina posto
    </ActionButton>
  );
}

export function CategoryForm({ category, nextOrder }: { category?: { id: string; name: string; length: string; beam: string; sortOrder: number }; nextOrder: number }) {
  return (
    <Form action={saveCategory} resetOnSuccess={!category} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8rem_8rem_6rem_auto] sm:items-end">
      {category && <input type="hidden" name="id" value={category.id} />}
      <Field name="name" label="Nome" defaultValue={category?.name ?? ""} placeholder="Es. VII · fino a 20,00 m" required />
      <Field name="maxLengthCm" label="Lunghezza max (m)" defaultValue={category?.length ?? ""} inputMode="decimal" required />
      <Field name="maxBeamCm" label="Larghezza max (m)" defaultValue={category?.beam ?? ""} inputMode="decimal" required />
      <Field name="sortOrder" label="Ordine" defaultValue={category?.sortOrder ?? nextOrder} inputMode="numeric" />
      <Submit variant={category ? "secondary" : "primary"}>{category ? "Salva" : "Aggiungi"}</Submit>
      <div className="sm:col-span-5">
        <FormMessage />
      </div>
    </Form>
  );
}

export function DeleteCategoryButton({ categoryId }: { categoryId: string }) {
  return (
    <ActionButton action={deleteCategory} fields={{ categoryId }} variant="ghost" size="sm" confirm="Eliminare questa categoria? Verranno eliminate anche le sue tariffe nei listini.">
      Elimina
    </ActionButton>
  );
}

export function AddMemberForm() {
  return (
    <Form action={addMember} resetOnSuccess className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field name="name" label="Nome e cognome" required autoComplete="off" />
        <Field name="email" label="Email" type="email" required autoComplete="off" />
        <SelectField name="role" label="Ruolo" defaultValue="banchina" options={ROLE_OPTIONS} />
        <Field name="password" label="Password provvisoria" type="text" required autoComplete="off" hint="Almeno 10 caratteri." />
      </div>
      <FormMessage />
      <Submit>Aggiungi utente</Submit>
    </Form>
  );
}

export function MemberRoleForm({ membershipId, role }: { membershipId: string; role: string }) {
  return (
    <Form action={changeMemberRole} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="membershipId" value={membershipId} />
      <select name="role" defaultValue={role} aria-label="Ruolo" className="input w-auto py-1 text-sm">
        {ROLE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Submit variant="secondary" size="sm">
        Cambia
      </Submit>
      <FormMessage />
    </Form>
  );
}

export function MemberActions({ membershipId, self }: { membershipId: string; self: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-3">
      <details>
        <summary className="link cursor-pointer text-sm">Reimposta password</summary>
        <Form action={resetMemberPassword} resetOnSuccess className="mt-2 flex flex-wrap items-end gap-2">
          <input type="hidden" name="membershipId" value={membershipId} />
          <Field name="password" label="Nuova password" type="text" autoComplete="off" required />
          <Submit variant="secondary" size="sm">
            Imposta
          </Submit>
          <div className="w-full">
            <FormMessage />
          </div>
        </Form>
      </details>
      {!self && (
        <ActionButton action={removeMember} fields={{ membershipId }} variant="ghost" size="sm" confirm="Togliere a questa persona l'accesso al porto?">
          Rimuovi
        </ActionButton>
      )}
    </div>
  );
}

export function OwnPasswordForm() {
  return (
    <Form action={changeOwnPassword} resetOnSuccess className="max-w-sm space-y-3">
      <Field name="current" label="Password attuale" type="password" autoComplete="current-password" required />
      <Field name="password" label="Nuova password" type="password" autoComplete="new-password" required hint="Almeno 10 caratteri." />
      <FormMessage />
      <Submit>Cambia password</Submit>
    </Form>
  );
}
