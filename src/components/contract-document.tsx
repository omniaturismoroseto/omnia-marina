import { Fragment } from "react";
import { and, desc, eq } from "drizzle-orm";
import { PortLogo } from "@/components/port-logo";
import { db } from "@/db";
import { berths, boats, contractItems, contractReplacedNumbers, contracts, marinas, owners } from "@/db/schema";
import { SERVICE_ITEM_KIND, itemHasPeriod, itemTitle, sortItems } from "@/lib/contract-items";
import { formatDate, todayRome } from "@/lib/dates";
import { auxEngine, describeEngine, mainEngine } from "@/lib/engines";
import { formatDimensions, formatMoney } from "@/lib/format";
import { portLogo } from "@/lib/logo";
import { CONTRACT_ITEM_LABEL, CONTRACT_TYPE_LABEL } from "@/lib/labels";
import { marinaAddress } from "@/lib/templates";
import { contractPart } from "@/lib/contract-texts";
import { defaultContractTemplate, parseTemplate, type TemplatePiece } from "@/lib/contract-template";
import { listCharges } from "@/server/charges";

// Il contratto come si stampa: lo usano la stampa dell'ufficio (/contratti/[id]/stampa), l'area diportista e l'anteprima in
// Impostazioni → Contratto. Il testo è il modello del porto (src/lib/contract-template.ts): qui i campi tra graffe diventano i dati.

/** Valore in evidenza, oppure una riga da compilare a mano se il dato manca. */
function V({ children, blank = "____________" }: { children?: React.ReactNode; blank?: string }) {
  const empty = children === null || children === undefined || children === "";
  return empty ? <span className="text-muted">{blank}</span> : <strong>{children}</strong>;
}

function Signatures({ tenant, lessor }: { tenant: React.ReactNode; lessor: React.ReactNode }) {
  return (
    <div className="mt-10 grid grid-cols-2 gap-16 text-center text-xs">
      <p className="border-t border-ink pt-1">{tenant}</p>
      <p className="border-t border-ink pt-1">{lessor}</p>
    </div>
  );
}

/** Una voce del riquadro riassuntivo in testa al contratto. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.8em] tracking-wider text-muted uppercase">{label}</dt>
      <dd className="mt-0.5 font-semibold">{children}</dd>
    </div>
  );
}

const SPACE_PHRASE: Record<"secca" | "auto_coperto" | "auto_scoperto" | "carrello", (ref: string | null) => string> = {
  secca: () => "uno spazio all'aperto nelle aree portuali per la sosta a terra dell'unità da diporto",
  auto_coperto: (ref) => `uno spazio destinato a posto auto coperto${ref ? ` n. ${ref}` : ""} nelle aree portuali`,
  auto_scoperto: (ref) => `uno spazio destinato a posto auto scoperto${ref ? ` n. ${ref}` : ""} nelle aree portuali`,
  carrello: () => "uno spazio all'aperto nelle aree portuali per la sosta del carrello e/o invasatura",
};

const TITLE_PART: Record<"secca" | "auto_coperto" | "auto_scoperto" | "carrello", string> = {
  secca: "sosta a terra",
  auto_coperto: "posto auto coperto",
  auto_scoperto: "posto auto scoperto",
  carrello: "sosta carrelli/invasi",
};

/** Contratto con cliente, barca e posto, solo se è del porto indicato. */
export async function loadContractDocument(marinaId: string, contractId: string) {
  const [row] = await db
    .select({ contract: contracts, owner: owners, boat: boats, berth: berths })
    .from(contracts)
    .innerJoin(owners, eq(owners.id, contracts.ownerId))
    .innerJoin(boats, eq(boats.id, contracts.boatId))
    .leftJoin(berths, eq(berths.id, contracts.berthId))
    .where(and(eq(contracts.id, contractId), eq(contracts.marinaId, marinaId)))
    .limit(1);
  return row ?? null;
}

export type ContractDocumentRow = NonNullable<Awaited<ReturnType<typeof loadContractDocument>>>;

/** Il testo del contratto del porto: quello scritto in Impostazioni → Contratto o, se manca, il modello dalle parti di prima. */
export function marinaContractTemplate(marina: typeof marinas.$inferSelect): string {
  return (
    marina.contractTemplate?.trim() ||
    defaultContractTemplate({ texts: marina.contractTexts, terms: marina.contractTerms, approval: marina.contractApprovalText, summary: marina.contractSummary })
  );
}

// Campi che restano in tondo (frasi o pezzi di frase); tutti gli altri dati, importi compresi, vanno in grassetto.
const PLAIN_FIELDS = new Set(["sede", "piva", "porto", "luogo", "pagamento", "iva", "titolo_spazi", "conduttore", "unita", "scadenze", "spese", "tipo"]);

const isEmpty = (v: React.ReactNode) => v === null || v === undefined || v === "" || v === false;

export async function ContractDocument({ marinaId, row, template }: { marinaId: string; row: ContractDocumentRow; template?: string }) {
  const { contract: c, owner, boat, berth } = row;

  const [[marina], itemRows, chargeRows, [replaced]] = await Promise.all([
    db.select().from(marinas).where(eq(marinas.id, marinaId)),
    db
      .select()
      .from(contractItems)
      .where(and(eq(contractItems.contractId, row.contract.id), eq(contractItems.marinaId, marinaId))),
    listCharges(marinaId, todayRome(), { contractId: row.contract.id }),
    db
      .select({ number: contractReplacedNumbers.number })
      .from(contractReplacedNumbers)
      .where(and(eq(contractReplacedNumbers.contractId, row.contract.id), eq(contractReplacedNumbers.marinaId, marinaId)))
      .orderBy(desc(contractReplacedNumbers.createdAt))
      .limit(1),
  ]);

  const items = sortItems(itemRows);
  const spaces = items.filter((it) => itemHasPeriod(it.kind)) as ((typeof items)[number] & { kind: keyof typeof SPACE_PHRASE })[];
  const gestione = items.find((it) => it.kind === "gestione");
  const rifiuti = items.find((it) => it.kind === "rifiuti");
  // Cauzioni e altri servizi presi dal listino: importo e aliquota propri.
  const services = items.filter((it) => it.kind === SERVICE_ITEM_KIND);
  const rentCents = c.amountCents + spaces.reduce((s, it) => s + it.amountCents, 0);
  const extrasCents = [gestione, rifiuti, ...services].reduce((s, it) => s + (it?.amountCents ?? 0), 0);

  // Scadenze di tutto il contratto (canone, spazi e spese), sommate per data.
  const dueByDate = new Map<string, number>();
  for (const ch of chargeRows) if (ch.status !== "annullato") dueByDate.set(ch.dueDate, (dueByDate.get(ch.dueDate) ?? 0) + ch.grossCents);
  const schedule = [...dueByDate.entries()].sort(([a], [b]) => a.localeCompare(b));

  const isCompany = owner.type === "azienda";
  const residence = [owner.city, owner.province ? `(${owner.province})` : null, owner.zip ? `CAP ${owner.zip}` : null].filter(Boolean).join(" ");
  const engine = [describeEngine(mainEngine(boat)), boat.engine].filter(Boolean).join(", ");
  const aux = describeEngine(auxEngine(boat));
  const titleExtras = [...new Set(spaces.map((it) => TITLE_PART[it.kind]))];
  const lessor = marina.legalName || marina.name;
  const logo = portLogo(marina);
  const texts = marina.contractTexts ?? {};
  const lines = parseTemplate(template ?? marinaContractTemplate(marina));

  const tenant = isCompany ? (
    <>
      alla società <V>{owner.displayName}</V>, P. IVA <V>{owner.vatNumber}</V>
      {owner.fiscalCode && owner.fiscalCode !== owner.vatNumber ? <>, codice fiscale {owner.fiscalCode}</> : null}, con sede in <V>{residence}</V> alla{" "}
      <V>{owner.address}</V>, telefono <V>{owner.phone}</V>, e-mail <V>{owner.email}</V>
      {owner.pec ? <>, PEC {owner.pec}</> : null}, in persona del legale rappresentante pro tempore, di seguito denominata <em>Conduttore</em>,
    </>
  ) : (
    <>
      al sig. / alla sig.ra <V>{owner.displayName}</V>, nato/a a <V>{owner.birthPlace}</V> il <V>{owner.birthDate ? formatDate(owner.birthDate) : null}</V>,
      residente in <V>{residence}</V> alla <V>{owner.address}</V>, codice fiscale <V>{owner.fiscalCode}</V>
      {owner.vatNumber ? <>, P. IVA {owner.vatNumber}</> : null}, telefono <V>{owner.phone}</V>, e-mail <V>{owner.email}</V>
      {owner.idDocType ? (
        <>
          , documento {owner.idDocType} n. {owner.idDocNumber}
        </>
      ) : null}
      , di seguito denominato/a <em>Conduttore</em>,
    </>
  );

  const unit = (
    <>
      proprietario della seguente unità da diporto: nome <V>{boat.name}</V>
      {boat.registration ? <>, matricola {boat.registration}</> : null}, cantiere <V>{boat.builder}</V>, modello <V>{boat.model}</V>, valore dichiarato{" "}
      <V>{boat.declaredValueCents !== null ? formatMoney(boat.declaredValueCents) : null}</V>, lunghezza fuori tutta <V>{boat.lengthCm} cm</V>, larghezza fuori
      tutta <V>{boat.beamCm} cm</V>, pescaggio massimo <V>{boat.draftCm ? `${boat.draftCm} cm` : null}</V>, motorizzazione <V>{engine}</V>
      {aux ? <>, motorizzazione ausiliaria {aux}</> : null}, assicurata per la responsabilità civile verso terzi con la Compagnia <V>{boat.insuranceCompany}</V>,
      polizza n. <V>{boat.insurancePolicy}</V>
      {boat.insuranceExpiry ? <>, con scadenza il {formatDate(boat.insuranceExpiry)}</> : null}.
    </>
  );

  const extrasSentence = (
    <>
      {gestione || rifiuti ? (
        <>
          Il conduttore, contestualmente alla stipula del presente contratto, unitamente al pagamento del canone di locazione, si impegna altresì
          {gestione && (
            <>
              {" "}
              al pagamento delle spese di gestione comuni relative al periodo di locazione pari a <strong>{formatMoney(gestione.amountCents)}</strong>
            </>
          )}
          {gestione && rifiuti && " e"}
          {rifiuti && (
            <>
              {" "}
              al rimborso della quota rifiuti pari a <strong>{formatMoney(rifiuti.amountCents)}</strong>
            </>
          )}
          .
        </>
      ) : (
        <>Per il periodo di locazione non sono previste spese di gestione comuni né quota rifiuti.</>
      )}
      {services.length > 0 && (
        <>
          {" "}
          Sono inoltre dovuti i seguenti importi:{" "}
          {services.map((it, i) => (
            <Fragment key={it.id}>
              {i > 0 && (i === services.length - 1 ? " e " : "; ")}
              {itemTitle(it)} <strong>{formatMoney(it.amountCents)}</strong>
              {it.vatRate === 0 ? " (senza IVA)" : ""}
            </Fragment>
          ))}
          .
        </>
      )}
    </>
  );

  const values: Record<string, React.ReactNode> = {
    locatore: lessor,
    sede: marina.address || marina.city ? ` con sede in ${[marina.city, marina.address ? `alla ${marina.address}` : null].filter(Boolean).join(" ")}` : "",
    piva: marina.vatNumber ? `, P. IVA ${marina.vatNumber}` : "",
    porto: marina.name,
    luogo: marina.city || "________________",
    conduttore: tenant,
    cliente: owner.displayName,
    codice_fiscale: owner.fiscalCode ?? "",
    unita: unit,
    barca: boat.name,
    misure: formatDimensions(boat.lengthCm, boat.beamCm),
    numero: c.number ?? "BOZZA",
    tipo: CONTRACT_TYPE_LABEL[c.type].toLowerCase(),
    posto: berth?.code ?? "____",
    inizio: formatDate(c.startDate),
    fine: formatDate(c.endDate),
    titolo_spazi: titleExtras.length > 0 ? ` – di area all'aperto per ${titleExtras.join(", ")}` : "",
    data_firma: c.signedOn ? formatDate(c.signedOn) : "____/____/________",
    canone_posto: formatMoney(c.amountCents),
    canone: formatMoney(rentCents),
    spese_totale: formatMoney(extrasCents),
    totale: formatMoney(rentCents + extrasCents),
    iva: String(c.vatRate),
    pagamento: schedule.length > 1 ? "alle scadenze di seguito indicate" : "e contestualmente alla stipula del presente contratto",
    scadenze:
      schedule.length > 1 ? (
        <>
          Scadenze di pagamento (canone e spese):{" "}
          {schedule.map(([date, cents], i) => (
            <span key={date} className="whitespace-nowrap tabular-nums">
              {i > 0 && "; "}
              {formatDate(date)} <strong>{formatMoney(cents)}</strong>
            </span>
          ))}
          .
        </>
      ) : null,
    spese: extrasSentence,
  };

  const blocks: Record<string, React.ReactNode> = {
    sintesi: (
      <section className="mt-4 break-inside-avoid rounded-md border border-ink/40 px-4 py-3 text-left">
        <p className="text-[0.85em] font-bold tracking-wider uppercase">In sintesi</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 print:grid-cols-4">
          <Fact label="Posto barca">{berth?.code ?? "—"}</Fact>
          <Fact label="Unità">
            {boat.name}
            <span className="block font-normal">{formatDimensions(boat.lengthCm, boat.beamCm)}</span>
          </Fact>
          <Fact label={`Periodo ${CONTRACT_TYPE_LABEL[c.type].toLowerCase()}`}>
            <span className="whitespace-nowrap">dal {formatDate(c.startDate)}</span> <span className="whitespace-nowrap">al {formatDate(c.endDate)}</span>
          </Fact>
          <Fact label="Assicurazione RC">{boat.insuranceExpiry ? `scade il ${formatDate(boat.insuranceExpiry)}` : "—"}</Fact>
          <Fact label="Canone (IVA incl.)">
            <strong className="tabular-nums">{formatMoney(rentCents)}</strong>
          </Fact>
          <Fact label="Spese e servizi">
            {extrasCents > 0 ? <strong className="tabular-nums">{formatMoney(extrasCents)}</strong> : "nessuna"}
          </Fact>
          <Fact label="Totale">
            <strong className="tabular-nums">{formatMoney(rentCents + extrasCents)}</strong>
          </Fact>
          <Fact label={schedule.length > 1 ? "Rate" : "Pagamento"}>
            {schedule.length > 1 ? `${schedule.length}, la prima il ${formatDate(schedule[0][0])}` : "alla firma"}
          </Fact>
        </dl>
      </section>
    ),
    elenco_spazi: (
      <ul className="mt-1 list-none space-y-0.5 pl-3">
        <li>
          – la porzione di banchina e specchio acqueo antistante individuata al numero <V>{berth?.code}</V>
          {c.type === "annuale" && <> e uno spazio all&apos;aperto nelle aree portuali per la sosta a secco della propria unità da diporto</>}, con inizio il{" "}
          <strong>{formatDate(c.startDate)}</strong> e termine il <strong>{formatDate(c.endDate)}</strong>;
        </li>
        {spaces.map((it) => (
          <li key={it.id}>
            – {SPACE_PHRASE[it.kind](it.reference)}, {it.annual ? "per l'anno solare, " : ""}con inizio il <strong>{formatDate(it.startDate)}</strong> e
            termine il <strong>{formatDate(it.endDate)}</strong>;
          </li>
        ))}
      </ul>
    ),
    // Importi sempre in grassetto, non solo il totale.
    tabella_canone: (
      <table className="mt-1 ml-3 w-[calc(100%-0.75rem)]">
        <tbody>
          <tr>
            <td className="py-0.5 pr-3">
              locazione del tratto di banchina e specchio acqueo antistante{c.type === "annuale" ? " e dello spazio per la sosta a secco" : ""}
              {berth ? ` (posto ${berth.code})` : ""}
            </td>
            <td className="py-0.5 text-right font-bold whitespace-nowrap tabular-nums">{formatMoney(c.amountCents)}</td>
          </tr>
          {spaces.map((it) => (
            <tr key={it.id}>
              <td className="py-0.5 pr-3">
                locazione {it.annual ? "annuale " : ""}
                {it.kind === "auto_coperto" || it.kind === "auto_scoperto" ? "del" : "dello"} {CONTRACT_ITEM_LABEL[it.kind].toLowerCase()}
                {it.reference ? ` n. ${it.reference}` : ""}
              </td>
              <td className="py-0.5 text-right font-bold whitespace-nowrap tabular-nums">{formatMoney(it.amountCents)}</td>
            </tr>
          ))}
          {spaces.length > 0 && (
            <tr className="border-t border-line">
              <td className="py-0.5 pr-3 font-semibold">totale canone di locazione</td>
              <td className="py-0.5 text-right font-bold whitespace-nowrap tabular-nums">{formatMoney(rentCents)}</td>
            </tr>
          )}
        </tbody>
      </table>
    ),
    firme: <Signatures tenant={contractPart(texts, "signTenant")} lessor={contractPart(texts, "signLessor")} />,
  };

  // Un pezzo di riga: testo (anche **grassetto**) o campo; un campo sconosciuto resta com'è scritto.
  const piece = (p: TemplatePiece, i: number) => {
    if (p.kind === "text") return p.bold ? <strong key={i}>{p.text}</strong> : <Fragment key={i}>{p.text}</Fragment>;
    if (!(p.field in values)) return <Fragment key={i}>{`{${p.field}}`}</Fragment>;
    const v = values[p.field];
    if (isEmpty(v)) return null;
    return p.bold || !PLAIN_FIELDS.has(p.field) ? <strong key={i}>{v}</strong> : <Fragment key={i}>{v}</Fragment>;
  };
  // Riga fatta solo di campi vuoti (es. {scadenze} quando si paga alla firma): non si stampa.
  const blank = (pieces: TemplatePiece[]) =>
    pieces.every((p) => (p.kind === "text" ? p.text.trim() === "" : p.field in values && isEmpty(values[p.field])));

  const body: React.ReactNode[] = [];
  lines.forEach((line, i) => {
    if (line.kind === "space") {
      body.push(<div key={i} className="h-2" aria-hidden="true" />);
      return;
    }
    if (line.kind === "block") {
      if (line.field === "firme") {
        // Luogo e data restano sulla stessa pagina delle firme.
        const prev = lines[i - 1];
        const keep = prev && prev.kind === "text" ? body.pop() : null;
        body.push(
          <section key={i} className="mt-4 break-inside-avoid">
            {keep}
            {blocks.firme}
          </section>,
        );
      } else body.push(<Fragment key={i}>{blocks[line.field]}</Fragment>);
      return;
    }
    if (blank(line.pieces)) return;
    const content = line.pieces.map(piece);
    if (line.kind === "title")
      body.push(
        <h1 key={i} className="mt-4 text-center text-[14px] font-bold uppercase print:text-[13px]">
          {content}
        </h1>,
      );
    else if (line.kind === "center")
      body.push(
        <p key={i} className="my-2 text-center font-bold">
          {content}
        </p>,
      );
    else if (line.kind === "article")
      body.push(
        <p key={i} className="mt-2">
          <strong>{line.number}</strong> {content}
        </p>,
      );
    else if (line.kind === "item")
      body.push(
        <p key={i} className="mt-0.5 pl-3">
          – {content}
        </p>,
      );
    else
      body.push(
        <p key={i} className="mt-1.5">
          {content}
        </p>,
      );
  });

  return (
    <>
      {/* Sul telefono il testo va a sinistra (giustificato apre buchi tra le parole); su carta e schermi larghi è giustificato. */}
      <article className="card mx-auto max-w-3xl p-5 text-[13px] leading-snug sm:p-8 sm:text-[12.5px] sm:text-justify print:max-w-none print:border-0 print:p-0 print:text-[11.5px] print:text-justify print:shadow-none">
        <header className="flex flex-col gap-3 border-b-2 border-ink pb-3 text-left sm:flex-row sm:items-start sm:justify-between sm:gap-6 print:flex-row print:items-start print:justify-between print:gap-6">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4 print:flex-row print:items-center print:gap-4">
            {logo && <PortLogo logo={logo} alt="" className="h-14 w-auto max-w-[10rem] shrink-0 sm:h-16 print:h-14" />}
            <div className="min-w-0">
              <p className="font-display text-xl leading-tight font-semibold">{lessor}</p>
              <p className="mt-1 text-xs break-words text-muted">
                {[marinaAddress(marina), marina.vatNumber ? `P. IVA ${marina.vatNumber}` : null, marina.phone, marina.email].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="shrink-0 sm:text-right print:text-right">
            <p className="text-xs tracking-widest text-muted uppercase">Contratto n.</p>
            {/* Le bozze non hanno numero: al suo posto si stampa BOZZA. */}
            {c.number ? (
              <p className="font-display text-xl font-semibold tabular-nums">{c.number}</p>
            ) : (
              <p className="font-display text-xl font-semibold tracking-wider text-bad">BOZZA</p>
            )}
            {/* Contratto attivo modificato: il nuovo numero sostituisce il precedente. */}
            {c.number && replaced && <p className="text-xs text-muted">sostituisce il n. {replaced.number}</p>}
          </div>
        </header>
        {body}
      </article>
    </>
  );
}
