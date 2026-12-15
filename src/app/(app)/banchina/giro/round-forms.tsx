"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, TriangleAlert } from "@/components/icons";
import { ActionButton, Field, Form, FormMessage, Submit, TextareaField } from "@/components/form";
import { Badge } from "@/components/ui";
import { checkBerthAction } from "@/server/dock-actions";
import { TaskPhotoField } from "../task-photo-field";

export type RoundBerth = {
  id: string;
  code: string;
  boatId: string | null;
  boatName: string | null;
  presence: string | null;
  result: "ok" | "problema" | null;
  taskId: string | null;
};

const PRESENCE: Record<string, string> = { in_porto: "in porto", fuori: "fuori in mare", atteso: "in arrivo" };

/** Un posto del giro: «A posto» con un tocco, «Problema» apre il modulo (cosa non va, foto) che crea la segnalazione. */
export function RoundBerthRow({ roundId, berth }: { roundId: string; berth: RoundBerth }) {
  const [editing, setEditing] = useState(berth.result === null);
  const [problem, setProblem] = useState(false);
  return (
    <li className={`border-b border-line-soft px-4 py-3 last:border-b-0 ${berth.result === "problema" ? "bg-bad-soft/40" : berth.result === "ok" ? "bg-ok-soft/40" : ""}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 min-w-12 shrink-0 items-center justify-center rounded-md bg-deep px-2 font-display text-base font-semibold text-white">
          {berth.code}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{berth.boatName ?? "Posto libero"}</p>
          {berth.boatName && berth.presence && <p className="text-sm text-muted">{PRESENCE[berth.presence] ?? ""}</p>}
        </div>
        {berth.result && !editing && (
          <span className="flex items-center gap-2">
            {berth.result === "ok" ? <Badge tone="ok">A posto</Badge> : <Badge tone="bad">Problema segnalato</Badge>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
              Cambia
            </button>
          </span>
        )}
      </div>
      {editing && !problem && (
        <div className="mt-2 flex flex-wrap gap-2">
          <ActionButton action={checkBerthAction} fields={{ roundId, berthId: berth.id, result: "ok" }} variant="primary" size="lg">
            <Check size={20} aria-hidden="true" />
            A posto
          </ActionButton>
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => setProblem(true)}>
            <TriangleAlert size={20} aria-hidden="true" />
            Problema
          </button>
          {berth.result && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
              Lascia com&apos;era
            </button>
          )}
        </div>
      )}
      {editing && problem && (
        <Form
          action={checkBerthAction}
          onSuccess={() => {
            setProblem(false);
            setEditing(false);
          }}
          className="mt-3 space-y-3"
        >
          <input type="hidden" name="roundId" value={roundId} />
          <input type="hidden" name="berthId" value={berth.id} />
          <input type="hidden" name="result" value="problema" />
          {berth.boatId && <input type="hidden" name="boatId" value={berth.boatId} />}
          <Field name="title" label="Cosa non va" placeholder="Es. cima consumata, parabordo mancante" required />
          <TextareaField name="description" label="Dettagli (facoltativo)" rows={2} />
          <TaskPhotoField />
          <FormMessage />
          <div className="flex flex-wrap gap-2">
            <Submit size="lg">Segnala il problema</Submit>
            <button type="button" className="btn btn-ghost" onClick={() => setProblem(false)}>
              Annulla
            </button>
          </div>
        </Form>
      )}
      {berth.result === "problema" && berth.taskId && !editing && (
        <p className="mt-1 text-xs text-muted">
          La segnalazione è tra quelle aperte in{" "}
          <Link href="/banchina#segnalazioni" className="link">
            Banchina
          </Link>
          .
        </p>
      )}
    </li>
  );
}
