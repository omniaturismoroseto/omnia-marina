import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { page } from "@/components/page";
import { Card, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { berths } from "@/db/schema";
import { OFFICE, requireMarina } from "@/lib/context";
import { ROLE_LABEL } from "@/lib/labels";
import { TARGET_ROLE_LABEL } from "@/lib/task-assignee";
import { marinaStaff } from "@/server/task-notify";
import { taskBoatOptions } from "@/server/dock";
import { one, uuidOrNull, type SearchParams } from "@/lib/params";
import { byBerthCode } from "@/server/berth-order";
import { NewTaskForm } from "../task-forms";

export const metadata: Metadata = { title: "Nuova segnalazione" };

// Nuova segnalazione dalla banchina, a pagina intera per il telefono; ?posto= la apre già sul posto.
export default page(async function NewTaskPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireMarina();
  const office = OFFICE.includes(ctx.role);
  // «Barca»: l'ufficio sceglie tra tutte, l'operatore di banchina solo tra quelle in porto adesso.
  const [list, staff, boatList] = await Promise.all([
    db.select({ id: berths.id, code: berths.code }).from(berths).where(eq(berths.marinaId, ctx.marinaId)).orderBy(...byBerthCode),
    marinaStaff(ctx.marinaId),
    taskBoatOptions(ctx.marinaId, !office),
  ]);
  // «A chi»: tutti, un ruolo, oppure una persona del porto (tranne chi scrive).
  const targets = [
    { value: "tutti", label: "Tutti" },
    { value: "ruolo:banchina", label: TARGET_ROLE_LABEL.banchina },
    { value: "ruolo:ufficio", label: TARGET_ROLE_LABEL.ufficio },
    { value: "ruolo:admin", label: TARGET_ROLE_LABEL.admin },
    ...staff.filter((p) => p.userId !== ctx.user.id).map((p) => ({ value: `persona:${p.userId}`, label: `${p.name} (${ROLE_LABEL[p.role]})` })),
  ];
  const sp = await searchParams;
  const wanted = uuidOrNull(one(sp.posto));
  const berthId = list.some((b) => b.id === wanted) ? wanted : null;
  // Dalla scheda del posto sulla mappa (?da=mappa) si torna lì.
  const fromMap = one(sp.da) === "mappa" && berthId;
  const backTo = fromMap ? { href: `/mappa?posto=${berthId}`, label: "Mappa" } : { href: "/banchina#segnalazioni", label: "Banchina" };
  return (
    <>
      <PageHeader title="Nuova segnalazione" back={backTo} help="banchina" />
      <Card>
        <NewTaskForm
          berths={list}
          berthId={berthId}
          boats={boatList.map((b) => ({ id: b.id, label: office ? `${b.name} · ${b.ownerName}${b.berthCode ? ` · ${b.berthCode}` : ""}` : `${b.name}${b.berthCode ? ` · ${b.berthCode}` : ""}`, berthId: b.berthId }))}
          boatHint={office ? undefined : "Solo le barche in porto adesso."}
          targets={targets}
          defaults={office ? { kind: "lavoro", target: "ruolo:banchina" } : { kind: "segnalazione", target: "tutti" }}
          doneHref={fromMap ? backTo.href : "/banchina?segnalata=1#segnalazioni"}
        />
      </Card>
    </>
  );
});
