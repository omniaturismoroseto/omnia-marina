import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, and, ne } from "drizzle-orm";
import { ContractDocument, loadContractDocument, marinaContractTemplate } from "@/components/contract-document";
import { page } from "@/components/page";
import { Card, Notice, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { contracts, marinas } from "@/db/schema";
import { requireMarina } from "@/lib/context";
import { contractPart } from "@/lib/contract-texts";
import { contractNumberLabel } from "@/lib/contract-numbers";
import { SettingsTabs } from "../tabs";
import { ContractTemplateForm } from "./contract-template-form";

export const metadata: Metadata = { title: "Contratto" };

// Contratto su misura: tutto il testo stampato, con i dati che entrano dai campi tra graffe, e l'anteprima sull'ultimo contratto.
export default page(async function ContractSettingsPage() {
  const ctx = await requireMarina(["admin"]);
  const [[marina], [latest]] = await Promise.all([
    db.select().from(marinas).where(eq(marinas.id, ctx.marinaId)),
    db
      .select({ id: contracts.id })
      .from(contracts)
      .where(and(eq(contracts.marinaId, ctx.marinaId), ne(contracts.status, "annullato")))
      .orderBy(desc(contracts.createdAt))
      .limit(1),
  ]);
  const preview = latest ? await loadContractDocument(ctx.marinaId, latest.id) : null;
  const texts = marina.contractTexts ?? {};

  return (
    <>
      <PageHeader help="impostazioni" title="Impostazioni" description="Dati del porto, struttura dei pontili, categorie e persone che vi lavorano." />
      <SettingsTabs current="contratto" />
      <div className="space-y-5">
        <Card title="Testo del contratto">
          <div className="mb-4 max-w-3xl space-y-2 text-sm text-muted">
            <p>
              Scrivi il contratto come serve al tuo porto, dal titolo alle firme. I dati di ogni contratto (cliente, barca, posto, date, importi,
              scadenze) entrano dai campi tra graffe, come <code>{"{cliente}"}</code> o <code>{"{tabella_canone}"}</code>: scegli i campi dalla colonna a
              lato. L&apos;intestazione con logo, dati della società e numero del contratto la mette l&apos;app.
            </p>
            <Notice tone="sea">Il testo precompilato è un modello di partenza: fallo verificare dal tuo consulente legale prima di usarlo con i clienti.</Notice>
          </div>
          <ContractTemplateForm
            key={marina.contractTemplate ?? ""}
            template={marinaContractTemplate(marina)}
            signTenant={contractPart(texts, "signTenant")}
            signLessor={contractPart(texts, "signLessor")}
          />
        </Card>
        <Card title="Anteprima">
          {preview ? (
            <>
              <p className="mb-4 text-sm text-muted">
                Il testo salvato sull&apos;ultimo contratto inserito ({contractNumberLabel(preview.contract.number)}, {preview.owner.displayName}).{" "}
                <Link href={`/contratti/${preview.contract.id}/stampa`} className="link">
                  Apri la stampa
                </Link>
              </p>
              <ContractDocument marinaId={ctx.marinaId} row={preview} />
            </>
          ) : (
            <p className="text-sm text-muted">L&apos;anteprima compare quando c&apos;è almeno un contratto.</p>
          )}
        </Card>
      </div>
    </>
  );
});
