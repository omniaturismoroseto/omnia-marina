import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { page } from "@/components/page";
import { Card, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { berths } from "@/db/schema";
import { requireMarina } from "@/lib/context";
import { one, uuidOrNull, type SearchParams } from "@/lib/params";
import { byBerthCode } from "@/server/berth-order";
import { NewTaskForm } from "../task-forms";

export const metadata: Metadata = { title: "Nuova segnalazione" };

// Nuova segnalazione dalla banchina, a pagina intera per il telefono; ?posto= la apre già sul posto.
export default page(async function NewTaskPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireMarina();
  const list = await db
    .select({ id: berths.id, code: berths.code })
    .from(berths)
    .where(eq(berths.marinaId, ctx.marinaId))
    .orderBy(...byBerthCode);
  const wanted = uuidOrNull(one((await searchParams).posto));
  const berthId = list.some((b) => b.id === wanted) ? wanted : null;
  return (
    <>
      <PageHeader title="Nuova segnalazione" back={{ href: "/banchina#segnalazioni", label: "Banchina" }} help="banchina" />
      <Card>
        <NewTaskForm berths={list} berthId={berthId} doneHref="/banchina?segnalata=1#segnalazioni" />
      </Card>
    </>
  );
});
