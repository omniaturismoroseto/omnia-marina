"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionButton, Field, Form, FormMessage, SelectField, Submit, TextareaField } from "@/components/form";
import { createTask, setTaskStatus } from "@/server/dock-actions";
import { PhotoField } from "@/components/photo-field";

type Option = { value: string; label: string };

/**
 * Nuova segnalazione, con destinatario («A chi») e foto facoltativa. Con `doneHref` dopo l'invio si torna lì (pagina a sé);
 * altrimenti il modulo si svuota. `defaults`: direzione e ufficio partono da «Lavoro da fare» per gli operatori di banchina.
 */
export function NewTaskForm({
  berths,
  berthId,
  boats = [],
  boatHint,
  doneHref,
  targets,
  defaults = { kind: "segnalazione", target: "tutti" },
}: {
  berths: { id: string; code: string }[];
  berthId?: string | null;
  // Barche da scegliere; `berthId` = il posto dove sono adesso, se in porto (si compilano a vicenda posto e barca).
  boats?: { id: string; label: string; berthId: string | null }[];
  boatHint?: string;
  doneHref?: string;
  targets: Option[];
  defaults?: { kind: string; target: string };
}) {
  const router = useRouter();
  const [sent, setSent] = useState(0);
  const boatAt = (id: string) => boats.find((b) => b.berthId === id)?.id ?? "";
  const [berth, setBerth] = useState(berthId ?? "");
  const [boat, setBoat] = useState(berthId ? boatAt(berthId) : "");
  return (
    <Form
      action={createTask}
      resetOnSuccess
      onSuccess={() => {
        setSent((n) => n + 1);
        setBerth(berthId ?? "");
        setBoat(berthId ? boatAt(berthId) : "");
        if (doneHref) router.push(doneHref);
      }}
      className="space-y-3"
    >
      <Field name="title" label="Cosa succede" placeholder="Es. colonnina senza corrente" required />
      <SelectField
        name="target"
        label="A chi"
        defaultValue={defaults.target}
        options={targets}
        hint="Chi la riceve ha un avviso sul telefono, se ha attivato le notifiche. Le urgenti avvisano sempre."
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SelectField
          name="kind"
          label="Tipo"
          defaultValue={defaults.kind}
          options={[
            { value: "segnalazione", label: "Segnalazione" },
            { value: "lavoro", label: "Lavoro da fare" },
            { value: "manutenzione", label: "Manutenzione" },
            { value: "assistenza", label: "Assistenza all'ormeggio" },
            { value: "servizio", label: "Servizio richiesto" },
          ]}
        />
        <SelectField
          name="priority"
          label="Priorità"
          defaultValue="normale"
          options={[
            { value: "bassa", label: "Bassa" },
            { value: "normale", label: "Normale" },
            { value: "alta", label: "Urgente" },
          ]}
        />
        <SelectField
          name="berthId"
          label="Posto barca"
          placeholder="Nessuno"
          value={berth}
          onChange={(e) => {
            setBerth(e.target.value);
            // Sul posto c'è una barca in porto: la si indica da sola.
            const here = boatAt(e.target.value);
            if (here) setBoat(here);
          }}
          options={berths.map((b) => ({ value: b.id, label: b.code }))}
        />
      </div>
      <SelectField
        name="boatId"
        label="Barca"
        placeholder="Nessuna"
        value={boat}
        hint={boatHint}
        onChange={(e) => {
          setBoat(e.target.value);
          const at = boats.find((b) => b.id === e.target.value)?.berthId;
          if (at) setBerth(at);
        }}
        options={boats.map((b) => ({ value: b.id, label: b.label }))}
      />
      <TextareaField name="description" label="Dettagli" rows={2} />
      <PhotoField resetKey={sent} />
      <FormMessage />
      <Submit size="lg">Registra segnalazione</Submit>
    </Form>
  );
}

export function TaskActions({ taskId, status }: { taskId: string; status: "aperta" | "in_corso" }) {
  const [closing, setClosing] = useState(false);
  if (closing) {
    return (
      <Form action={setTaskStatus} className="mt-2 space-y-2">
        <input type="hidden" name="taskId" value={taskId} />
        <input type="hidden" name="status" value="chiusa" />
        <Field name="resolution" label="Com'è stata risolta (facoltativo)" />
        <FormMessage />
        <div className="flex gap-2">
          <Submit size="sm">Chiudi segnalazione</Submit>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setClosing(false)}>
            Annulla
          </button>
        </div>
      </Form>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {status === "aperta" && (
        <ActionButton action={setTaskStatus} fields={{ taskId, status: "in_corso" }} size="sm">
          Prendi in carico
        </ActionButton>
      )}
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setClosing(true)}>
        Chiudi
      </button>
    </div>
  );
}
