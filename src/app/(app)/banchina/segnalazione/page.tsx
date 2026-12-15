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
import { one, uuidOrNull, type SearchParams } from "@/lib/params";
import { byBerthCode } from "@/server/berth-order";
import { NewTaskForm } from "../task-forms";

export const metadata: Metadata = { title: "Nuova segnalazione" };

// Nuova segnalazione dalla banchina, a pagina intera per il telefono; ?posto= la apre già sul posto.
export default page(async function NewTaskPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireMarina();
  const [list, staff] = await Promise.all([
    db.select({ id: berths.id, code: berths.code }).from(berths).where(eq(berths.marinaId, ctx.marinaId)).orderBy(...byBerthCode),
    marinaStaff(ctx.marinaId),
  ]);
  // «A chi»: tutti, un ruolo, oppure una persona del porto (tranne chi scrive).
  const targets = [
    { value: "tutti", label: "Tutti" },
    { value: "ruolo:banchina", label: TARGET_ROLE_LABEL.banchina },
    { value: "ruolo:ufficio", label: TARGET_ROLE_LABEL.ufficio },
    { value: "ruolo:admin", label: TARGET_ROLE_LABEL.admin },
    ...staff.filter((p) => p.userId !== ctx.user.id).map((p) => ({ value: `persona:${p.userId}`, label: `${p.name} (${ROLE_LABEL[p.role]})` })),
  ];
  const office = OFFICE.includes(ctx.role);
  const wanted = uuidOrNull(one((await searchParams).posto));
  const berthId = list.some((b) => b.id === wanted) ? wanted : null;
  return (
    <>
      <PageHeader title="Nuova segnalazione" back={{ href: "/banchina#segnalazioni", label: "Banchina" }} help="banchina" />
      <Card>
        <NewTaskForm
          berths={list}
          berthId={berthId}
          targets={targets}
          defaults={office ? { kind: "lavoro", target: "ruolo:banchina" } : { kind: "segnalazione", target: "tutti" }}
          doneHref="/banchina?segnalata=1#segnalazioni"
        />
      </Card>
    </>
  );
});
