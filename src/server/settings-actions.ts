"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, eq, inArray, isNull, ne, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { berthCategories, berths, contracts, marinas, memberships, ownerAccess, pierSections, piers, users } from "@/db/schema";
import { audit } from "@/lib/audit";
import { isAccountManagerEmail, visibleUser } from "@/lib/account-manager";
import { destroyUserSessions } from "@/lib/auth/session";
import { requireMarina, requireUser } from "@/lib/context";
import { f, fail, formId, parseForm, type FormState } from "@/lib/forms";
import { ROLE_LABEL } from "@/lib/labels";
import { renameCodes } from "@/lib/berth-codes";
import { customContractTexts } from "@/lib/contract-texts";
import { movedOrder, parseIdList } from "@/lib/pier-merge";
import { berthSlots } from "@/lib/plan";
import { placeNewBerths, targetSection } from "@/lib/plan-extend";
import { traceFromColumns } from "@/lib/plan-units";
import { pierGroupKey } from "@/lib/pricing";
import { parseCoordinates } from "@/lib/weather";
import { checkPassword, createAccount, setPassword } from "./credentials";
import { activeContractMessage, activeContractsOnBerths } from "./contracts";
import { DomainError, toFormState } from "./errors";
import { stepHistory, withMarinaHistory, withPierHistory, type HistoryArea } from "./settings-history";
import { arrangeUnit, dissolveSection, keepBerthsOnPier, flipNumbering, moveBerthsToSection, organizeStructures, regroupIntoModule, renameModule, setModules, mergePiers, renameSection, sectionFromBerths, splitSection, type MergeResult } from "./piers";

const ACCOUNT_SERVICE_DOWN = "Il servizio di accesso non risponde: riprova tra qualche minuto.";

const structureName = () =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().min(1, "Dai un nome alla banchina o al pontile").max(40, "Al massimo 40 caratteri"));
const ADMIN = ["admin" as const];
const who = (ctx: { marinaId: string; user: { id: string } }) => ({ marinaId: ctx.marinaId, userId: ctx.user.id });
const password = (message = "Almeno 10 caratteri") => z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().min(10, message).max(200));

// ───────────────────────── Porto ─────────────────────────

const marinaSchema = z.object({
  name: f.text("Inserisci il nome del porto"),
  legalName: f.optText(),
  vatNumber: f.optText(),
  fiscalCode: f.optText(),
  address: f.optText(),
  zip: f.optText(),
  city: f.optText(),
  province: f.optText(),
  phone: f.optText(),
  email: f.optEmail(),
  vhfChannel: f.optText(),
  defaultVatRate: f.int(0, 30, "Aliquota non valida"),
  serviceFeeCents: f.optMoney(),
  wasteFeeCents: f.optMoney(),
  formerOwnerLabel: f.text("Dai un nome alla categoria"),
});

export async function saveMarina(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(marinaSchema, formData);
  if (!parsed.ok) return parsed.state;
  await db.transaction((tx) =>
    withMarinaHistory(tx, who(ctx), "Dati del porto", Object.keys(marinaSchema.shape), async () => {
      await tx
        .update(marinas)
        .set({ ...parsed.data, province: parsed.data.province?.toUpperCase() ?? null })
        .where(eq(marinas.id, ctx.marinaId));
      await audit(ctx, "modifica", "porto", ctx.marinaId, "Dati del porto", tx);
    }),
  );
  revalidatePath("/", "layout");
  return { ok: true, message: "Dati salvati." };
}

const boaterSettingsSchema = z.object({
  officeHours: f.optText(),
  boaterInfo: f.optText(),
  coordinates: f.optText(),
  windAlertKnots: f.int(10, 80, "Scegli una soglia tra 10 e 80 nodi"),
  waveAlertM: z.preprocess(
    (v) => (typeof v === "string" && /^\d+([.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : Number.NaN),
    z.number({ error: "Scrivi i metri, per esempio 2,5" }).min(0.5, "Almeno 0,5 m").max(10, "Al massimo 10 m"),
  ),
  alertZone: f.optText(),
  windAlertAuto: f.checkbox(),
});

// Area diportisti e allerte: orari, informazioni utili, posizione del porto e allerta vento.
export async function saveBoaterSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(boaterSettingsSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { coordinates, ...data } = parsed.data;
  const position = coordinates ? parseCoordinates(coordinates) : null;
  if (coordinates && !position) {
    return fail("Controlla i campi evidenziati.", { coordinates: "Scrivi latitudine e longitudine, per esempio 42.6589, 14.0256" });
  }
  await db.transaction((tx) =>
    withMarinaHistory(tx, who(ctx), "Area diportisti e allerte", [...Object.keys(data), "latitude", "longitude"], async () => {
      await tx
        .update(marinas)
        .set({ ...data, latitude: position?.latitude ?? null, longitude: position?.longitude ?? null })
        .where(eq(marinas.id, ctx.marinaId));
      await audit(ctx, "modifica", "porto", ctx.marinaId, "Area diportisti e allerte", tx);
    }),
  );
  revalidatePath("/", "layout");
  return { ok: true, message: "Impostazioni salvate." };
}

const textsSchema = z.object({ privacyPolicyText: f.optText() });

/** Versione dell'informativa dopo un cambio di testo: il numero successivo («1.0» → «2»). Serve solo a richiedere la presa visione. */
function nextPrivacyVersion(current: string): string {
  const n = Number.parseInt(current, 10);
  return String(Number.isFinite(n) ? n + 1 : 2);
}

// Informativa privacy. La versione non si scrive più a mano: cambia da sola quando cambia il testo, così i diportisti la rivedono.
export async function saveLegalTexts(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(textsSchema, formData);
  if (!parsed.ok) return parsed.state;
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ text: marinas.privacyPolicyText, version: marinas.privacyPolicyVersion })
      .from(marinas)
      .where(eq(marinas.id, ctx.marinaId));
    const changed = (current.text ?? "").trim() !== (parsed.data.privacyPolicyText ?? "").trim();
    const privacyPolicyVersion = changed ? nextPrivacyVersion(current.version) : current.version;
    await withMarinaHistory(tx, who(ctx), "Informativa privacy", ["privacyPolicyText", "privacyPolicyVersion"], async () => {
      await tx.update(marinas).set({ privacyPolicyText: parsed.data.privacyPolicyText, privacyPolicyVersion }).where(eq(marinas.id, ctx.marinaId));
      await audit(ctx, "modifica", "porto", ctx.marinaId, changed ? "Informativa privacy (testo cambiato)" : "Informativa privacy", tx);
    });
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Informativa salvata." };
}

// Contratto su misura (Impostazioni → Contratto): tutto il testo stampato e le scritte sotto le firme.
const templateSchema = z.object({
  contractTemplate: z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : ""),
    z.string().min(1, "Il contratto non può essere vuoto").max(100_000, "Testo troppo lungo"),
  ),
  signTenant: f.optText(),
  signLessor: f.optText(),
});

export async function saveContractTemplate(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(templateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { contractTemplate, signTenant, signLessor } = parsed.data;
  await db.transaction(async (tx) => {
    const [current] = await tx.select({ texts: marinas.contractTexts }).from(marinas).where(eq(marinas.id, ctx.marinaId));
    const contractTexts = customContractTexts({ ...current.texts, signTenant: signTenant ?? "", signLessor: signLessor ?? "" });
    await withMarinaHistory(tx, who(ctx), "Testo del contratto", ["contractTemplate", "contractTexts"], async () => {
      await tx.update(marinas).set({ contractTemplate, contractTexts }).where(eq(marinas.id, ctx.marinaId));
      await audit(ctx, "modifica", "porto", ctx.marinaId, "Testo del contratto", tx);
    });
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Contratto salvato: vale per tutti i contratti, anche già fatti, alla prossima stampa." };
}

// ───────────────────────── Indietro / Avanti ─────────────────────────

// «Indietro» e «Avanti» delle modifiche salvate: area «porto» (Impostazioni → Porto) o «pontile» (scheda del pontile).
export async function stepSettingsHistory(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const area = String(formData.get("area") ?? "") as HistoryArea;
  if (area !== "pontile" && area !== "porto") return fail("Richiesta non valida.");
  const redo = formData.get("direction") === "avanti";
  let targetId = ctx.marinaId;
  if (area === "pontile") {
    const pierId = formId(formData, "targetId");
    if (!pierId) return fail("Darsena non trovata.");
    const [pier] = await db.select({ id: piers.id }).from(piers).where(and(eq(piers.id, pierId), eq(piers.marinaId, ctx.marinaId)));
    if (!pier) return fail("Darsena non trovata.");
    targetId = pier.id;
  }
  try {
    const label = await db.transaction(async (tx) => {
      const l = await stepHistory(tx, who(ctx), area, targetId, redo);
      await audit(ctx, "modifica", area === "porto" ? "porto" : "pontile", targetId, `${redo ? "Rifatto" : "Annullato"}: ${l}`, tx);
      return l;
    });
    revalidatePath("/", "layout");
    return { ok: true, message: `${redo ? "Rifatto" : "Annullato"}: ${label}.` };
  } catch (err) {
    return toFormState(err);
  }
}

// ───────────────────────── Pontili e posti ─────────────────────────

const pierSchema = z.object({
  id: f.optId(),
  code: f.text("Indica una sigla"),
  name: f.text("Indica il nome"),
  sortOrder: f.int(0, 999, "Numero non valido"),
  // Risposta alla domanda sul nome già usato: «separati», «esistente» (nuovo pontile: usa quello che c'è) o «unisci:<id>».
  sameName: f.optText(),
});

/** Pontile che ha già il nome scritto nel modulo: il modulo chiede se unirli o tenerli separati. */
export interface SameNamePier {
  id: string;
  code: string;
  name: string;
  berths: number;
}
export type PierFormState = (NonNullable<FormState> & { sameName?: SameNamePier[] }) | undefined;

export async function savePier(_prev: FormState, formData: FormData): Promise<PierFormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(pierSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { id, sameName, ...data } = parsed.data;
  data.code = data.code.toUpperCase();

  // Stesso nome (senza badare a maiuscole e spazi) di un altro pontile: prima si chiede che cosa fare.
  const key = pierGroupKey(data.name);
  const others = await db
    .select({ id: piers.id, code: piers.code, name: piers.name, berths: sql<number>`(select count(*) from "berths" where "berths"."pier_id" = "piers"."id")::int` })
    .from(piers)
    .where(and(eq(piers.marinaId, ctx.marinaId), id ? ne(piers.id, id) : undefined));
  const matches = others.filter((p) => pierGroupKey(p.name) === key);
  // Se il nome non cambia (es. si corregge solo la sigla) la domanda è già stata fatta: niente da chiedere.
  const [current] = id ? await db.select({ name: piers.name }).from(piers).where(and(eq(piers.id, id), eq(piers.marinaId, ctx.marinaId))) : [];
  const nameChanged = !current || pierGroupKey(current.name) !== key;
  if (matches.length > 0 && nameChanged && !sameName) {
    const list = matches.map((p) => `${p.name} (sigla ${p.code})`).join(", ");
    return {
      message: `Il nome è già usato da ${list}. Vuoi unirli in un pontile solo o tenerli separati?`,
      errors: { name: "Nome già usato" },
      sameName: matches,
    };
  }

  const mergeInto = sameName?.startsWith("unisci:") ? matches.find((p) => `unisci:${p.id}` === sameName) : undefined;
  if (sameName && sameName !== "separati" && !mergeInto && !(sameName === "esistente" && !id && matches.length > 0)) {
    return fail("Scelta non valida: riprova.");
  }

  // Nuovo pontile con il nome di uno esistente: non se ne crea un altro, i posti si aggiungono a quello.
  if (!id && (sameName === "esistente" || mergeInto)) {
    const existing = mergeInto ?? matches[0];
    return { ok: true, message: `Nessun nuovo pontile: aggiungi i posti a «${existing.name}» (sigla ${existing.code}).` };
  }

  if (id && mergeInto) {
    let result: MergeResult;
    try {
      result = await db.transaction(async (tx) => {
        const updated = await tx
          .update(piers)
          .set(data)
          .where(and(eq(piers.id, id), eq(piers.marinaId, ctx.marinaId)))
          .returning({ id: piers.id });
        if (updated.length === 0) throw new DomainError("Darsena non trovata.");
        const merged = await mergePiers(tx, ctx.marinaId, mergeInto.id, [id]);
        await audit(ctx, "modifica", "pontile", mergeInto.id, `Unito ${data.code} in ${mergeInto.code} (${merged.moved} posti)`, tx);
        return merged;
      });
    } catch (err) {
      const state = toFormState(err);
      return err instanceof DomainError ? state : { ...state, message: "Esiste già una darsena con questa sigla.", errors: { code: "Sigla già usata" } };
    }
    revalidatePath("/", "layout");
    // La scheda di questo pontile sparisce: il risultato lo mostra la pagina.
    redirect(mergedUrl(result));
  }
  try {
    if (id) {
      const updated = await db
        .update(piers)
        .set(data)
        .where(and(eq(piers.id, id), eq(piers.marinaId, ctx.marinaId)))
        .returning({ id: piers.id });
      if (updated.length === 0) return fail("Darsena non trovata.");
    } else {
      await db.insert(piers).values({ marinaId: ctx.marinaId, ...data });
    }
  } catch (err) {
    const state = toFormState(err);
    return { ...state, message: "Esiste già una darsena con questa sigla.", errors: { code: "Sigla già usata" } };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Salvato." : "Darsena aggiunta." };
}

// Esito dell'unione nell'indirizzo della pagina: lo legge `mergeNotice` in Pontili e posti.
function mergedUrl(r: MergeResult): string {
  const q = new URLSearchParams({ pontile: r.target.id, unito: r.target.id, da: r.merged.map((p) => p.code).join(","), posti: String(r.moved) });
  return `/impostazioni/pontili?${q}`;
}

// Unisce in `targetId` tutti i pontili del porto con il suo stesso nome.
export async function mergePierGroup(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const targetId = formId(formData, "targetId");
  if (!targetId) return fail("Darsena non trovata.");
  const all = await db.select({ id: piers.id, name: piers.name }).from(piers).where(eq(piers.marinaId, ctx.marinaId));
  const target = all.find((p) => p.id === targetId);
  if (!target) return fail("Darsena non trovata.");
  const sources = all.filter((p) => p.id !== targetId && pierGroupKey(p.name) === pierGroupKey(target.name)).map((p) => p.id);
  if (sources.length === 0) return fail("Non ci sono altre darsene con questo nome.");
  let result: MergeResult;
  try {
    result = await db.transaction(async (tx) => {
      const merged = await mergePiers(tx, ctx.marinaId, targetId, sources);
      await audit(ctx, "modifica", "pontile", targetId, `Uniti ${merged.merged.map((p) => p.code).join(", ")} in ${merged.target.code} (${merged.moved} posti)`, tx);
      return merged;
    });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  redirect(mergedUrl(result));
}

// Sposta un pontile di un posto in su o in giù nell'ordine (mappa, elenchi, tariffe).
// Nuovo ordine dei pontili, trascinando le righe in Pontili e posti: l'elenco completo degli id, dal primo all'ultimo.
export async function reorderPiers(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const ids = parseIdList(formData.get("ids"));
  const rows = await db.select({ id: piers.id, sortOrder: piers.sortOrder }).from(piers).where(eq(piers.marinaId, ctx.marinaId));
  const known = new Set(rows.map((p) => p.id));
  if (ids.length !== rows.length || ids.some((id) => !known.has(id))) return fail("L'elenco delle darsene è cambiato: ricarica la pagina.");
  const current = new Map(rows.map((p) => [p.id, p.sortOrder]));
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) {
      if (current.get(id) !== i) await tx.update(piers).set({ sortOrder: i }).where(and(eq(piers.id, id), eq(piers.marinaId, ctx.marinaId)));
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

// «Unisci con un altro pontile…» dal menu del pontile: i suoi posti passano al pontile scelto (anche con un altro nome).
export async function mergePierInto(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = String(formData.get("pierId") ?? "");
  const targetId = String(formData.get("targetId") ?? "");
  if (!z.uuid().safeParse(pierId).success || !z.uuid().safeParse(targetId).success) return fail("Scegli la darsena a cui unirla.");
  if (pierId === targetId) return fail("Scegli un'altra darsena.");
  let result: MergeResult;
  try {
    result = await db.transaction(async (tx) => {
      const merged = await mergePiers(tx, ctx.marinaId, targetId, [pierId]);
      await audit(ctx, "modifica", "pontile", targetId, `Unito ${merged.merged.map((p) => p.code).join(", ")} in ${merged.target.code} (${merged.moved} posti)`, tx);
      return merged;
    });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  redirect(mergedUrl(result));
}

export async function movePier(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = String(formData.get("pierId") ?? "");
  const direction = formData.get("direction") === "su" ? "su" : "giu";
  const rows = await db
    .select({ id: piers.id, sortOrder: piers.sortOrder })
    .from(piers)
    .where(eq(piers.marinaId, ctx.marinaId))
    .orderBy(asc(piers.sortOrder), asc(piers.code));
  const order = movedOrder(
    rows.map((p) => p.id),
    pierId,
    direction,
  );
  if (!order) return rows.some((p) => p.id === pierId) ? { ok: true } : fail("Darsena non trovata.");
  // Si riscrive l'ordine 0, 1, 2…: così anche numeri doppi o con buchi tornano in fila.
  const current = new Map(rows.map((p) => [p.id, p.sortOrder]));
  await db.transaction(async (tx) => {
    for (const [i, id] of order.entries()) {
      if (current.get(id) !== i) await tx.update(piers).set({ sortOrder: i }).where(and(eq(piers.id, id), eq(piers.marinaId, ctx.marinaId)));
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deletePier(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = formId(formData, "pierId");
  if (!pierId) return fail("Darsena non trovata.");
  try {
    const deleted = await db
      .delete(piers)
      .where(and(eq(piers.id, pierId), eq(piers.marinaId, ctx.marinaId)))
      .returning({ name: piers.name });
    if (deleted.length === 0) return fail("Darsena non trovata.");
    await audit(ctx, "eliminazione", "pontile", pierId, deleted[0].name);
  } catch (err) {
    return { ...toFormState(err), message: "La darsena ha posti con contratti collegati e non può essere eliminata." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

const generateSchema = z.object({
  pierId: f.id(),
  prefix: f.text("Indica il prefisso"),
  from: f.int(1, 999, "Numero non valido"),
  to: f.int(1, 999, "Numero non valido"),
  layout: f.choice(["alternati", "sx", "dx"]),
  categoryId: f.id("Scegli la categoria"),
  draftCm: f.optMeters(),
  hasWater: f.checkbox(),
  hasPower: f.checkbox(),
  // Tratto scelto (pontili uniti): vuoto = quello della sigla, vedi targetSection.
  sectionId: f.optId(),
});

// Crea in blocco i posti di un pontile (es. da A1 ad A20; i numeri non hanno zeri davanti), con le misure della categoria scelta.
export async function generateBerths(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(generateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  if (d.to < d.from) return fail("Controlla i campi evidenziati.", { to: "Deve essere maggiore o uguale al primo numero." });
  if (d.to - d.from >= 200) return fail("Controlla i campi evidenziati.", { to: "Al massimo 200 posti per volta." });

  const [pier] = await db
    .select()
    .from(piers)
    .where(and(eq(piers.id, d.pierId), eq(piers.marinaId, ctx.marinaId)))
    .limit(1);
  const [category] = await db
    .select()
    .from(berthCategories)
    .where(and(eq(berthCategories.id, d.categoryId), eq(berthCategories.marinaId, ctx.marinaId)))
    .limit(1);
  if (!pier) return fail("Darsena non trovata.");
  if (!category) return fail("Controlla i campi evidenziati.", { categoryId: "Categoria non trovata." });
  const prefix = d.prefix.toUpperCase();

  // Pontile unito: i posti nuovi vanno nel tratto con la stessa sigla (CN13 nel tratto dei CN), altrimenti nell'ultimo.
  const [sections, pierBerths] = await Promise.all([
    db
      .select()
      .from(pierSections)
      .where(and(eq(pierSections.pierId, pier.id), eq(pierSections.marinaId, ctx.marinaId)))
      .orderBy(asc(pierSections.sortOrder)),
    db
      .select({
        code: berths.code,
        sectionId: berths.sectionId,
        side: berths.side,
        position: berths.position,
        x: berths.planX,
        y: berths.planY,
        angle: berths.planAngle,
        lengthCm: berths.lengthCm,
        beamCm: berths.beamCm,
      })
      .from(berths)
      .where(and(eq(berths.pierId, pier.id), eq(berths.marinaId, ctx.marinaId))),
  ]);
  const chosen = d.sectionId ? sections.find((x) => x.id === d.sectionId) : undefined;
  if (d.sectionId && !chosen) return fail("Banchina o pontile non trovato.");
  const section = chosen ?? targetSection(sections, pierBerths, prefix);

  // I nuovi posti proseguono dopo quelli già presenti sullo stesso lato (vedi berthSlots).
  const [{ nextSx, nextDx }] = await db
    .select({
      nextSx: sql<number>`coalesce(max(${berths.position}) filter (where ${berths.side} = 'sx') + 1, 0)::int`,
      nextDx: sql<number>`coalesce(max(${berths.position}) filter (where ${berths.side} = 'dx') + 1, 0)::int`,
    })
    .from(berths)
    .where(eq(berths.pierId, pier.id));

  const slots = berthSlots(d.layout, d.to - d.from + 1, nextSx, nextDx);
  const values = slots.map((slot, i) => ({
    marinaId: ctx.marinaId,
    pierId: pier.id,
    sectionId: section?.id ?? null,
    categoryId: category.id,
    code: `${prefix}${d.from + i}`,
    side: slot.side,
    position: slot.position,
    lengthCm: category.maxLengthCm,
    beamCm: category.maxBeamCm,
    draftCm: d.draftCm,
    hasWater: d.hasWater,
    hasPower: d.hasPower,
  }));

  const created = await db.insert(berths).values(values).onConflictDoNothing().returning({
    id: berths.id,
    side: berths.side,
    position: berths.position,
    lengthCm: berths.lengthCm,
    beamCm: berths.beamCm,
  });
  const placed = await placeOnPlan(ctx.marinaId, created, section ?? pier, pierBerths.filter((b) => b.sectionId === (section?.id ?? null)));
  await audit(ctx, "creazione", "posti barca", pier.id, `${created.length} posti (${values[0].code}–${values[values.length - 1].code})`);
  revalidatePath("/", "layout");
  const skipped = values.length - created.length;
  const where = section ? `in ${section.label}` : "nella darsena";
  const plan =
    placed === null || created.length === 0
      ? ""
      : placed === created.length
        ? ` Già disposti sulla pianta ${where}, dopo gli altri: se serve ritoccali in Mappa del porto.`
        : placed > 0
          ? ` ${placed} già disposti sulla pianta ${where}; gli altri (fuori dalla foto) vanno disposti in Mappa del porto.`
          : " Sulla pianta vanno disposti in Pianta dal vero: questo pontile non è ancora disegnato.";
  const made = created.length === 1 ? "1 posto creato" : `${created.length} posti creati`;
  return { ok: true, message: `${made}${skipped > 0 ? `, ${skipped} già esistenti saltati` : ""}.${plan}` };
}

/**
 * Dispone sulla foto i posti appena creati, in coda a quelli della stessa struttura (pontile o tratto): vedi placeNewBerths.
 * Restituisce quanti ne ha disposti, o null se il porto non ha ancora la pianta con la scala.
 */
async function placeOnPlan(
  marinaId: string,
  created: { id: string; side: "sx" | "dx"; position: number; lengthCm: number; beamCm: number }[],
  unit: { planAx: number | null; planAy: number | null; planBx: number | null; planBy: number | null; planWidthM: number | null },
  unitBerths: { side: "sx" | "dx"; position: number; x: number | null; y: number | null; angle: number | null; lengthCm: number; beamCm: number }[],
): Promise<number | null> {
  const [marina] = await db
    .select({ width: marinas.planWidth, height: marinas.planHeight, pxPerMeter: marinas.planPxPerMeter })
    .from(marinas)
    .where(eq(marinas.id, marinaId));
  if (!marina?.width || !marina.height || !marina.pxPerMeter) return null;
  const existing = unitBerths.flatMap((b) => (b.x !== null && b.y !== null ? [{ ...b, x: b.x, y: b.y, angle: b.angle ?? 0 }] : []));
  // Come nell'editor: un posto può sporgere un poco dal bordo della foto, non stare altrove.
  const margin = 0.1;
  const inside = (p: { x: number; y: number }) =>
    p.x >= -marina.width! * margin && p.x <= marina.width! * (1 + margin) && p.y >= -marina.height! * margin && p.y <= marina.height! * (1 + margin);
  const placements = placeNewBerths(existing, created, traceFromColumns(unit), marina.pxPerMeter).filter(inside);
  if (placements.length === 0) return 0;
  await db.transaction(async (tx) => {
    for (const p of placements) {
      await tx
        .update(berths)
        .set({ planX: p.x, planY: p.y, planAngle: p.angle })
        .where(and(eq(berths.id, p.id), eq(berths.marinaId, marinaId)));
    }
  });
  return placements.length;
}

const berthSchema = z.object({
  id: f.id(),
  code: f.text("Indica il codice"),
  categoryId: f.optId(),
  side: f.choice(["sx", "dx"]),
  position: f.int(0, 999, "Numero non valido"),
  lengthCm: f.meters(),
  beamCm: f.meters(),
  draftCm: f.optMeters(),
  hasWater: f.checkbox(),
  hasPower: f.checkbox(),
  status: f.choice(["attivo", "manutenzione", "fuori_servizio"]),
  notes: f.optText(),
});

export async function saveBerth(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(berthSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { id, ...data } = parsed.data;
  data.code = data.code.toUpperCase();
  if (data.categoryId) {
    const [cat] = await db
      .select({ id: berthCategories.id })
      .from(berthCategories)
      .where(and(eq(berthCategories.id, data.categoryId), eq(berthCategories.marinaId, ctx.marinaId)))
      .limit(1);
    if (!cat) return fail("Controlla i campi evidenziati.", { categoryId: "Categoria non trovata." });
  }
  // Il codice di un posto con un contratto attivo non si cambia (il contratto lo legge dal posto).
  const [current] = await db
    .select({ code: berths.code, lengthCm: berths.lengthCm, beamCm: berths.beamCm })
    .from(berths)
    .where(and(eq(berths.id, id), eq(berths.marinaId, ctx.marinaId)))
    .limit(1);
  if (!current) return fail("Posto non trovato.");
  if (current.code !== data.code) {
    const active = await activeContractsOnBerths(db, ctx.marinaId, [id]);
    if (active.length > 0) return fail(activeContractMessage(active), { code: "Posto con un contratto attivo" });
  }
  try {
    // Sulla pianta il posto resta attaccato al pontile e cambia misura verso l'acqua.
    const updated = await db.transaction(async (tx) => {
      const rows = await tx
        .update(berths)
        .set(data)
        .where(and(eq(berths.id, id), eq(berths.marinaId, ctx.marinaId)))
        .returning({ id: berths.id });
      await keepBerthsOnPier(tx, ctx.marinaId, [{ id, lengthCm: current.lengthCm, beamCm: current.beamCm }]);
      return rows;
    });
    if (updated.length === 0) return fail("Posto non trovato.");
  } catch (err) {
    return { ...toFormState(err), message: "Esiste già un posto con questo codice.", errors: { code: "Codice già usato" } };
  }
  await audit(ctx, "modifica", "posto barca", id, data.code);
  revalidatePath("/", "layout");
  // Dal pannello del posto in Pontili e posti si resta sulla pagina.
  if (formData.get("stay")) return { ok: true, message: `Posto ${data.code} salvato.` };
  redirect("/impostazioni/pontili");
}

export async function deleteBerth(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const berthId = formId(formData, "berthId");
  if (!berthId) return fail("Posto non trovato.");
  try {
    const deleted = await db
      .delete(berths)
      .where(and(eq(berths.id, berthId), eq(berths.marinaId, ctx.marinaId)))
      .returning({ code: berths.code });
    if (deleted.length === 0) return fail("Posto non trovato.");
    await audit(ctx, "eliminazione", "posto barca", berthId, deleted[0].code);
  } catch (err) {
    return { ...toFormState(err), message: "Il posto ha contratti collegati: mettilo fuori servizio invece di eliminarlo." };
  }
  revalidatePath("/", "layout");
  if (formData.get("stay")) return { ok: true, message: "Posto eliminato." };
  redirect("/impostazioni/pontili");
}

const keep = <T extends string>(values: readonly [T, ...T[]]) => z.preprocess((v) => (v === "" || v === undefined ? null : v), z.enum(values).nullable());

const berthsBulkSchema = z.object({
  pierId: f.id(),
  categoryId: f.optId(),
  categorySizes: f.checkbox(),
  lengthCm: f.optMeters(),
  beamCm: f.optMeters(),
  draftCm: f.optMeters(),
  status: keep(["attivo", "manutenzione", "fuori_servizio"]),
  hasWater: keep(["si", "no"]),
  hasPower: keep(["si", "no"]),
});

// Posti scelti nella scheda di un pontile: solo quelli del porto e di quel pontile.
async function pickedBerths(marinaId: string, pierId: string, formData: FormData) {
  const ids = parseIdList(formData.get("berthIds"));
  if (ids.length === 0) return [];
  return db
    .select({ id: berths.id, code: berths.code, lengthCm: berths.lengthCm, beamCm: berths.beamCm })
    .from(berths)
    .where(and(eq(berths.marinaId, marinaId), eq(berths.pierId, pierId), inArray(berths.id, ids)));
}

// Cambia insieme i posti scelti: i campi lasciati su «non cambiare» (o vuoti) restano come sono.
export async function updateBerths(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(berthsBulkSchema, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  const list = await pickedBerths(ctx.marinaId, d.pierId, formData);
  if (list.length === 0) return fail("Scegli almeno un posto.");

  const set: Partial<typeof berths.$inferInsert> = {};
  if (d.categoryId) {
    const [category] = await db
      .select()
      .from(berthCategories)
      .where(and(eq(berthCategories.id, d.categoryId), eq(berthCategories.marinaId, ctx.marinaId)))
      .limit(1);
    if (!category) return fail("Controlla i campi evidenziati.", { categoryId: "Categoria non trovata." });
    set.categoryId = category.id;
    if (d.categorySizes) {
      set.lengthCm = category.maxLengthCm;
      set.beamCm = category.maxBeamCm;
    }
  } else if (d.categorySizes) {
    return fail("Controlla i campi evidenziati.", { categoryId: "Scegli la categoria da cui prendere le misure." });
  }
  // Con «misure della categoria» le misure scritte (precompilate con quelle comuni ai posti) non contano.
  const sizesFromCategory = Boolean(d.categoryId && d.categorySizes);
  if (d.lengthCm !== null && !sizesFromCategory) set.lengthCm = d.lengthCm;
  if (d.beamCm !== null && !sizesFromCategory) set.beamCm = d.beamCm;
  if (d.draftCm !== null) set.draftCm = d.draftCm;
  if (d.status) set.status = d.status;
  if (d.hasWater) set.hasWater = d.hasWater === "si";
  if (d.hasPower) set.hasPower = d.hasPower === "si";
  if (Object.keys(set).length === 0) return fail("Scegli che cosa cambiare.");

  await db.transaction((tx) =>
    withPierHistory(tx, who(ctx), d.pierId, `Modifica di ${list.length} ${list.length === 1 ? "posto" : "posti"}`, async () => {
      await tx
        .update(berths)
        .set(set)
        .where(
          and(
            eq(berths.marinaId, ctx.marinaId),
            inArray(
              berths.id,
              list.map((b) => b.id),
            ),
          ),
        );
      if (set.lengthCm !== undefined || set.beamCm !== undefined) await keepBerthsOnPier(tx, ctx.marinaId, list);
      await audit(ctx, "modifica", "posti barca", d.pierId, `${list.length} posti (${list.map((b) => b.code).join(", ")})`, tx);
    }),
  );
  revalidatePath("/", "layout");
  return { ok: true, message: `${list.length} ${list.length === 1 ? "posto aggiornato" : "posti aggiornati"}.` };
}

const renameSchema = z.object({
  pierId: f.id(),
  prefix: z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().min(1, "Indica la sigla").max(6, "Al massimo 6 caratteri")),
  numbering: f.choice(["mantieni", "rinumera"]),
  from: f.int(0, 999, "Numero non valido"),
});

// Cambia sigla (e, se serve, numeri) ai posti scelti: CN1…CS35 → G1…G65. I contratti restano collegati ai posti.
export async function renameBerths(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(renameSchema, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  const list = await pickedBerths(ctx.marinaId, d.pierId, formData);
  if (list.length === 0) return fail("Scegli almeno un posto.");
  const result = renameCodes(list, d.prefix, d.numbering === "rinumera" ? { mode: "rinumera", from: d.from } : { mode: "mantieni" });
  if (!result.ok) return fail(result.message);
  const changes = result.codes.filter((c) => list.find((b) => b.id === c.id)!.code !== c.code);
  if (changes.length === 0) return { ok: true, message: "I codici sono già questi." };

  // Un codice nuovo non può essere di un posto rimasto fuori dalla scelta (anche su un altro pontile).
  const picked = list.map((b) => b.id);
  const [clash] = await db
    .select({ code: berths.code })
    .from(berths)
    .where(
      and(
        eq(berths.marinaId, ctx.marinaId),
        inArray(
          berths.code,
          changes.map((c) => c.code),
        ),
        notInArray(berths.id, picked),
      ),
    )
    .limit(1);
  if (clash) return fail(`Il codice ${clash.code} è già di un altro posto: scegli un'altra sigla o un altro numero di partenza.`);

  // Nessun codice cambia se uno dei posti da rinominare ha un contratto attivo.
  const active = await activeContractsOnBerths(
    db,
    ctx.marinaId,
    changes.map((c) => c.id),
  );
  if (active.length > 0) return fail(activeContractMessage(active));

  await db.transaction((tx) => withPierHistory(tx, who(ctx), d.pierId, `Codici di ${changes.length} ${changes.length === 1 ? "posto" : "posti"}`, async () => {
    // Prima codici provvisori, poi quelli nuovi: così due posti scelti possono anche scambiarsi il codice.
    for (const c of changes) {
      await tx.update(berths).set({ code: `~${c.id}` }).where(and(eq(berths.id, c.id), eq(berths.marinaId, ctx.marinaId)));
    }
    for (const c of changes) {
      await tx.update(berths).set({ code: c.code }).where(and(eq(berths.id, c.id), eq(berths.marinaId, ctx.marinaId)));
    }
    const first = changes[0];
    const last = changes[changes.length - 1];
    await audit(ctx, "modifica", "posti barca", d.pierId, `Codici di ${changes.length} posti (${list.find((b) => b.id === first.id)!.code} → ${first.code} … ${last.code})`, tx);
  }));
  revalidatePath("/", "layout");
  const codes = result.codes.map((c) => c.code);
  return { ok: true, message: `${changes.length} ${changes.length === 1 ? "codice cambiato" : "codici cambiati"}: ora da ${codes[0]} a ${codes[codes.length - 1]}.` };
}

const sectionSchema = z.object({
  pierId: f.id(),
  label: structureName(),
});

// I posti scelti diventano una banchina o un pontile nuovo della darsena, che nell'editor si sposta e si traccia da solo.
export async function makeBerthSection(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(sectionSchema, formData);
  if (!parsed.ok) return parsed.state;
  const ids = parseIdList(formData.get("berthIds"));
  try {
    const count = await db.transaction((tx) =>
      withPierHistory(tx, who(ctx), parsed.data.pierId, `Nuova struttura «${parsed.data.label}»`, async () => {
        const n = await sectionFromBerths(tx, ctx.marinaId, parsed.data.pierId, ids, parsed.data.label);
        await audit(ctx, "modifica", "pontile", parsed.data.pierId, `Struttura «${parsed.data.label}» (${n} posti)`, tx);
        return n;
      }),
    );
    revalidatePath("/", "layout");
    return { ok: true, message: `«${parsed.data.label}» creato con ${count} ${count === 1 ? "posto" : "posti"}: sulla mappa ora si sposta da solo.` };
  } catch (err) {
    return toFormState(err);
  }
}

const arrangeSchema = z.object({
  pierId: f.id(),
  sectionId: f.optId(),
  layout: f.choice(["alternati", "sx", "dx"]),
});

// Ridispone i posti di un tratto (o del pontile): ordine di codice dalla radice, lati scelti; sulla pianta lungo la sua linea.
export async function arrangeBerths(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(arrangeSchema, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  try {
    const result = await db.transaction((tx) =>
      withPierHistory(tx, who(ctx), d.pierId, "Disposizione dei posti", async () => {
        const r = await arrangeUnit(tx, ctx.marinaId, d.pierId, d.sectionId, d.layout);
        await audit(ctx, "modifica", "posti barca", d.pierId, `Disposizione di ${r.count} posti (${d.layout})`, tx);
        return r;
      }),
    );
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: `${result.count} posti ridisposti in ordine di codice.${result.onPlan ? " Sulla pianta sono stati rimessi lungo la linea: se serve ritoccali in Mappa del porto." : ""}`,
    };
  } catch (err) {
    return toFormState(err);
  }
}

// Gira la prua delle barche sulla mappa per le banchine o i pontili dei posti scelti (i posti fuori dalle strutture: la darsena).
// Cambia solo il disegno: numeri, lati e posizioni dei posti restano uguali.
export async function flipBowsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = formId(formData, "pierId");
  if (!pierId) return fail("Darsena non trovata.");
  const ids = parseIdList(formData.get("berthIds"));
  if (ids.length === 0) return fail("Scegli almeno un posto.");
  try {
    const names = await db.transaction((tx) =>
      withPierHistory(tx, who(ctx), pierId, "Prua delle barche girata", async () => {
        const [pier] = await tx
          .select({ id: piers.id, name: piers.name })
          .from(piers)
          .where(and(eq(piers.id, pierId), eq(piers.marinaId, ctx.marinaId)));
        if (!pier) throw new DomainError("Darsena non trovata.");
        const rows = await tx
          .select({ sectionId: berths.sectionId })
          .from(berths)
          .where(and(inArray(berths.id, ids), eq(berths.pierId, pierId), eq(berths.marinaId, ctx.marinaId)));
        if (rows.length === 0) throw new DomainError("Posti non trovati.");
        const sections = await tx
          .select({ id: pierSections.id, label: pierSections.label })
          .from(pierSections)
          .where(and(eq(pierSections.pierId, pierId), eq(pierSections.marinaId, ctx.marinaId)));
        const known = new Map(sections.map((sec) => [sec.id, sec.label]));
        // Come sulla mappa: un posto fuori dalle strutture (o in una che non è della darsena) sta con la darsena.
        const chosen = new Set(rows.map((r) => (r.sectionId && known.has(r.sectionId) ? r.sectionId : null)));
        const done: string[] = [];
        for (const sectionId of chosen) {
          if (sectionId) {
            await tx
              .update(pierSections)
              .set({ bowFlipped: sql`not ${pierSections.bowFlipped}` })
              .where(and(eq(pierSections.id, sectionId), eq(pierSections.marinaId, ctx.marinaId)));
            done.push(known.get(sectionId)!);
          } else {
            await tx
              .update(piers)
              .set({ bowFlipped: sql`not ${piers.bowFlipped}` })
              .where(and(eq(piers.id, pierId), eq(piers.marinaId, ctx.marinaId)));
            done.push(pier.name);
          }
        }
        await audit(ctx, "modifica", "pianta del porto", pierId, `Prua delle barche girata: ${done.join(", ")}`, tx);
        return done;
      }),
    );
    revalidatePath("/", "layout");
    return { ok: true, message: `Prua delle barche girata sulla mappa: ${names.join(", ")}.` };
  } catch (err) {
    return toFormState(err);
  }
}

const flipSchema = z.object({
  pierId: f.id(),
  mode: f.choice(["estremi", "lati"]),
});

// Gira la numerazione di un tratto o di un modulo: dall'altra estremità o con i lati scambiati.
export async function flipBerthNumbering(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(flipSchema, formData);
  if (!parsed.ok) return parsed.state;
  const ids = parseIdList(formData.get("berthIds"));
  const { pierId, mode } = parsed.data;
  try {
    const n = await db.transaction((tx) =>
      withPierHistory(tx, who(ctx), pierId, mode === "estremi" ? "Numerazione dall'altra estremità" : "Lati scambiati", async () => {
        const count = await flipNumbering(tx, ctx.marinaId, pierId, ids, mode);
        await audit(ctx, "modifica", "posti barca", pierId, `Numerazione girata (${mode === "estremi" ? "dall'altra estremità" : "lati scambiati"}) di ${count} posti`, tx);
        return count;
      }),
    );
    revalidatePath("/", "layout");
    return { ok: true, message: mode === "estremi" ? `Numerazione girata: ${n} posti, ora dall'altra estremità.` : `Lati scambiati per ${n} posti.` };
  } catch (err) {
    return toFormState(err);
  }
}

const layoutSchema = z.array(z.object({ id: z.uuid(), module: z.number().int().min(1).max(100000).nullable() })).max(2000);

// Moduli dalla scheda del pontile: i posti scelti diventano un modulo nuovo o entrano in uno che c'è già (target = numero o «new»).
export async function setBerthModuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = formId(formData, "pierId");
  if (!pierId) return fail("Darsena non trovata.");
  const ids = parseIdList(formData.get("berthIds"));
  if (ids.length === 0) return fail("Scegli almeno un posto.");
  const rawTarget = String(formData.get("target") ?? "");
  const target = rawTarget === "new" ? ("new" as const) : Number.parseInt(rawTarget, 10);
  if (target !== "new" && !Number.isInteger(target)) return fail("Scegli il modulo.", { target: "Scegli il modulo" });
  let layout: z.infer<typeof layoutSchema>;
  try {
    layout = layoutSchema.parse(JSON.parse(String(formData.get("layout") ?? "[]")));
  } catch {
    return fail("Dati dei moduli non validi: ricarica la pagina.");
  }
  // Posti di tratti diversi: prima si riuniscono in un tratto solo, poi diventano un modulo.
  if (formData.get("regroup") === "1") {
    const label = String(formData.get("label") ?? "").trim();
    if (!label || label.length > 20) return fail("Controlla i campi evidenziati.", { label: label ? "Al massimo 20 caratteri" : "Dai un nome al tratto" });
    try {
      const n = await db.transaction((tx) =>
        withPierHistory(tx, who(ctx), pierId, `Unisci nel tratto «${label}»`, async () => {
          const count = await regroupIntoModule(tx, ctx.marinaId, pierId, ids, label);
          await audit(ctx, "modifica", "pontile", pierId, `${count} posti riuniti nel tratto «${label}», in un modulo solo`, tx);
          return count;
        }),
      );
      revalidatePath("/", "layout");
      return { ok: true, message: `Fatto: i ${n} posti ora sono nel tratto «${label}», in un modulo solo.` };
    } catch (err) {
      return toFormState(err);
    }
  }
  try {
    const r = await db.transaction((tx) =>
      withPierHistory(tx, who(ctx), pierId, "Unisci in un modulo", async () => {
        const result = await setModules(tx, ctx.marinaId, pierId, layout, ids, target);
        await audit(ctx, "modifica", "pontile", pierId, `${result.count} posti nel modulo ${result.module}`, tx);
        return result;
      }),
    );
    revalidatePath("/", "layout");
    return { ok: true, message: target === "new" ? `Fatto: i ${r.count} posti ora sono un modulo solo.` : `Fatto: ${r.count} posti aggiunti al modulo.` };
  } catch (err) {
    return toFormState(err);
  }
}

const moduleNameSchema = z.object({
  pierId: f.id(),
  module: f.int(1, 10000),
  name: z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().max(30, "Al massimo 30 caratteri")),
});

export async function renameModuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(moduleNameSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { pierId, module, name } = parsed.data;
  try {
    await db.transaction((tx) =>
      withPierHistory(tx, who(ctx), pierId, "Nome del modulo", async () => {
        await renameModule(tx, ctx.marinaId, pierId, parseIdList(formData.get("berthIds")), module, name);
        await audit(ctx, "modifica", "pontile", pierId, name ? `Modulo ${module} chiamato «${name}»` : `Modulo ${module} senza nome`, tx);
      }),
    );
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: name ? "Modulo rinominato." : "Nome del modulo tolto." };
}

const sectionLabelSchema = z.object({
  sectionId: f.id(),
  label: structureName(),
  kind: z.preprocess((v) => (v === "banchina" || v === "pontile" ? v : undefined), z.enum(["banchina", "pontile"]).optional()),
});

async function sectionPier(tx: Tx, marinaId: string, sectionId: string): Promise<string> {
  const [row] = await tx
    .select({ pierId: pierSections.pierId })
    .from(pierSections)
    .where(and(eq(pierSections.id, sectionId), eq(pierSections.marinaId, marinaId)));
  if (!row) throw new DomainError("Banchina o pontile non trovato.");
  return row.pierId;
}

export async function renameSectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(sectionLabelSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    await db.transaction(async (tx) => {
      const pierId = await sectionPier(tx, ctx.marinaId, parsed.data.sectionId);
      await withPierHistory(tx, who(ctx), pierId, "Nome e tipo della struttura", async () => {
        await renameSection(tx, ctx.marinaId, parsed.data.sectionId, parsed.data.label, parsed.data.kind);
        await audit(ctx, "modifica", "tratto", parsed.data.sectionId, `${parsed.data.kind === "pontile" ? "Pontile" : "Banchina"} «${parsed.data.label}»`, tx);
      });
    });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Salvato." };
}

// Divide una darsena in banchine e pontili: ogni modulo riconosciuto sulla pianta diventa una struttura a sé.
export async function organizeStructuresAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = String(formData.get("pierId") ?? "");
  if (!z.uuid().safeParse(pierId).success) return fail("Darsena non trovata.");
  try {
    const n = await db.transaction(async (tx) => {
      const [marina] = await tx.select({ m: marinas.planPxPerMeter }).from(marinas).where(eq(marinas.id, ctx.marinaId));
      return withPierHistory(tx, who(ctx), pierId, "Divisa in banchine e pontili", async () => {
        const count = await organizeStructures(tx, ctx.marinaId, pierId, marina?.m ?? null);
        await audit(ctx, "modifica", "pontile", pierId, `Divisa in ${count} banchine e pontili`, tx);
        return count;
      });
    });
    revalidatePath("/", "layout");
    return { ok: true, message: `Fatto: ${n === 1 ? "una struttura" : `${n} banchine e pontili`}. Controlla nomi e tipi.` };
  } catch (err) {
    return toFormState(err);
  }
}

const newSectionSchema = z.object({
  pierId: f.id(),
  label: structureName(),
  kind: f.choice(["banchina", "pontile"]),
});

// Nuova banchina o nuovo pontile (vuoto) in una darsena; i posti si aggiungono poi con «Aggiungi posti».
export async function createSectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(newSectionSchema, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  try {
    await db.transaction(async (tx) => {
      const [pier] = await tx.select({ id: piers.id }).from(piers).where(and(eq(piers.id, d.pierId), eq(piers.marinaId, ctx.marinaId)));
      if (!pier) throw new DomainError("Darsena non trovata.");
      const existing = await tx.select({ sortOrder: pierSections.sortOrder }).from(pierSections).where(eq(pierSections.pierId, pier.id));
      await tx
        .insert(pierSections)
        .values({ marinaId: ctx.marinaId, pierId: pier.id, label: d.label, kind: d.kind, sortOrder: existing.reduce((max, x) => Math.max(max, x.sortOrder), -1) + 1 });
      await audit(ctx, "crea", "tratto", null, `${d.kind === "pontile" ? "Pontile" : "Banchina"} «${d.label}»`, tx);
    });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `${d.kind === "pontile" ? "Pontile creato" : "Banchina creata"}: ora aggiungi i posti.` };
}

// Sposta i posti scelti in un'altra banchina o pontile della stessa darsena.
export async function moveToSectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = String(formData.get("pierId") ?? "");
  const sectionId = String(formData.get("sectionId") ?? "");
  const ids = String(formData.get("berthIds") ?? "").split(",").filter((id) => z.uuid().safeParse(id).success);
  if (!z.uuid().safeParse(pierId).success) return fail("Darsena non trovata.");
  if (!z.uuid().safeParse(sectionId).success) return fail("Scegli dove spostarli.", { sectionId: "Scegli dove spostarli" });
  try {
    const n = await db.transaction((tx) =>
      withPierHistory(tx, who(ctx), pierId, "Posti spostati", async () => {
        const count = await moveBerthsToSection(tx, ctx.marinaId, pierId, ids, sectionId);
        await audit(ctx, "modifica", "pontile", pierId, `${count} posti spostati in un'altra struttura`, tx);
        return count;
      }),
    );
    revalidatePath("/", "layout");
    return { ok: true, message: n === 0 ? "Erano già lì." : `Spostati ${n === 1 ? "1 posto" : `${n} posti`}.` };
  } catch (err) {
    return toFormState(err);
  }
}

export async function dissolveSectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const sectionId = String(formData.get("sectionId") ?? "");
  if (!z.uuid().safeParse(sectionId).success) return fail("Banchina o pontile non trovato.");
  try {
    await db.transaction(async (tx) => {
      const pierId = await sectionPier(tx, ctx.marinaId, sectionId);
      await withPierHistory(tx, who(ctx), pierId, "Tratto tolto", async () => {
        const r = await dissolveSection(tx, ctx.marinaId, sectionId);
        await audit(ctx, "modifica", "pontile", r.pierId, `Tolto il tratto «${r.label}»`, tx);
      });
    });
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

const splitSchema = z.object({
  sectionId: f.id(),
  code: f.text("Indica una sigla"),
  name: f.text("Indica il nome"),
});

// Separa un tratto in un pontile a sé.
export async function splitSectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(splitSchema, formData);
  if (!parsed.ok) return parsed.state;
  const code = parsed.data.code.toUpperCase();
  let pierId: string;
  try {
    pierId = await db.transaction(async (tx) => {
      const r = await splitSection(tx, ctx.marinaId, parsed.data.sectionId, { code, name: parsed.data.name });
      await audit(ctx, "creazione", "pontile", r.pierId, `${parsed.data.name} (${code}) separato da un pontile unito, ${r.moved} posti`, tx);
      return r.pierId;
    });
  } catch (err) {
    const state = toFormState(err);
    return err instanceof DomainError ? state : { ...state, message: "Esiste già una darsena con questa sigla.", errors: { code: "Sigla già usata" } };
  }
  revalidatePath("/", "layout");
  redirect(`/impostazioni/pontili?pontile=${pierId}`);
}

// Elimina i posti scelti; quelli con contratti (anche vecchi) restano: vanno messi fuori servizio.
export async function deleteBerths(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const pierId = formId(formData, "pierId");
  if (!pierId) return fail("Darsena non trovata.");
  const list = await pickedBerths(ctx.marinaId, pierId, formData);
  if (list.length === 0) return fail("Scegli almeno un posto.");
  const ids = list.map((b) => b.id);
  const linked = await db
    .selectDistinct({ berthId: contracts.berthId })
    .from(contracts)
    .where(and(eq(contracts.marinaId, ctx.marinaId), inArray(contracts.berthId, ids)));
  const blocked = new Set(linked.map((r) => r.berthId));
  const free = list.filter((b) => !blocked.has(b.id));
  if (free.length > 0) {
    await db.delete(berths).where(
      and(
        eq(berths.marinaId, ctx.marinaId),
        inArray(
          berths.id,
          free.map((b) => b.id),
        ),
      ),
    );
    await audit(ctx, "eliminazione", "posti barca", pierId, `${free.length} posti (${free.map((b) => b.code).join(", ")})`);
  }
  revalidatePath("/", "layout");
  const kept = list.filter((b) => blocked.has(b.id)).map((b) => b.code);
  const text = `${free.length} ${free.length === 1 ? "posto eliminato" : "posti eliminati"}.`;
  if (kept.length === 0) return { ok: true, message: text };
  return {
    ok: free.length > 0,
    message: `${free.length > 0 ? `${text} ` : ""}${kept.join(", ")} ${kept.length === 1 ? "ha contratti collegati" : "hanno contratti collegati"}: mettili fuori servizio invece di eliminarli.`,
  };
}

// ───────────────────────── Categorie ─────────────────────────

const categorySchema = z.object({
  id: f.optId(),
  name: f.text("Indica il nome"),
  maxLengthCm: f.meters(),
  maxBeamCm: f.meters(),
  sortOrder: f.int(0, 999, "Numero non valido"),
});

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(categorySchema, formData);
  if (!parsed.ok) return parsed.state;
  const { id, ...data } = parsed.data;
  if (id) {
    const updated = await db
      .update(berthCategories)
      .set(data)
      .where(and(eq(berthCategories.id, id), eq(berthCategories.marinaId, ctx.marinaId)))
      .returning({ id: berthCategories.id });
    if (updated.length === 0) return fail("Categoria non trovata.");
  } else {
    await db.insert(berthCategories).values({ marinaId: ctx.marinaId, ...data });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Salvata." : "Categoria aggiunta." };
}

export async function deleteCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const categoryId = formId(formData, "categoryId");
  if (!categoryId) return fail("Categoria non trovata.");
  const deleted = await db
    .delete(berthCategories)
    .where(and(eq(berthCategories.id, categoryId), eq(berthCategories.marinaId, ctx.marinaId)))
    .returning({ name: berthCategories.name });
  if (deleted.length === 0) return fail("Categoria non trovata.");
  await audit(ctx, "eliminazione", "categoria", categoryId, deleted[0].name);
  revalidatePath("/", "layout");
  return { ok: true };
}

// ───────────────────────── Utenti ─────────────────────────

const ROLES = ["admin", "ufficio", "banchina"] as const;

const memberSchema = z.object({
  name: f.text("Inserisci nome e cognome"),
  email: f.email(),
  role: f.choice(ROLES),
  password: password("Password provvisoria di almeno 10 caratteri"),
});

// Aggiunge una persona al porto. Se l'email ha già un account, viene solo collegata al porto
// (nome e password restano i suoi); altrimenti nasce un nuovo account con la password provvisoria.
export async function addMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(memberSchema, formData);
  if (!parsed.ok) return parsed.state;
  const d = parsed.data;
  if (isAccountManagerEmail(d.email)) return fail("Controlla i campi evidenziati.", { email: "Questa email non si può aggiungere al porto." });

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, d.email)).limit(1);
  if (existing) {
    const [already] = await db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.userId, existing.id), eq(memberships.marinaId, ctx.marinaId)))
      .limit(1);
    if (already) return fail("Controlla i campi evidenziati.", { email: "Questa persona fa già parte del porto." });
    await db.insert(memberships).values({ userId: existing.id, marinaId: ctx.marinaId, role: d.role });
    await audit(ctx, "aggiunta utente", "utente", existing.id, `${d.email} · ${ROLE_LABEL[d.role]}`);
    revalidatePath("/", "layout");
    return { ok: true, message: "L'email aveva già un account: è stata collegata al porto e accede con la password che già usa." };
  }

  try {
    await db.transaction(async (tx) => {
      const userId = await createAccount(tx, { email: d.email, name: d.name, password: d.password });
      await tx.insert(memberships).values({ userId, marinaId: ctx.marinaId, role: d.role });
      await audit(ctx, "aggiunta utente", "utente", userId, `${d.email} · ${ROLE_LABEL[d.role]}`, tx);
    });
  } catch (error) {
    console.error("Creazione dell'account non riuscita", error);
    return fail(ACCOUNT_SERVICE_DOWN);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Utente creato. Comunicagli la password provvisoria: potrà cambiarla dal proprio account." };
}

// L'account manager non compare tra gli utenti del porto: la direzione non può né vederlo né cambiarlo.
async function loadMembership(marinaId: string, membershipId: string) {
  const [row] = await db
    .select({ m: memberships })
    .from(memberships)
    .innerJoin(users, and(eq(users.id, memberships.userId), visibleUser()))
    .where(and(eq(memberships.id, membershipId), eq(memberships.marinaId, marinaId)))
    .limit(1);
  return row?.m ?? null;
}

// Le altre persone con ruolo Direzione (l'account manager non conta: il porto deve avere una direzione sua).
async function otherAdmins(marinaId: string, membershipId: string): Promise<number> {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(memberships)
    .innerJoin(users, and(eq(users.id, memberships.userId), visibleUser()))
    .where(and(eq(memberships.marinaId, marinaId), eq(memberships.role, "admin"), ne(memberships.id, membershipId)));
  return count;
}

const roleSchema = z.object({ membershipId: f.id(), role: f.choice(ROLES) });

export async function changeMemberRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(roleSchema, formData);
  if (!parsed.ok) return parsed.state;
  const m = await loadMembership(ctx.marinaId, parsed.data.membershipId);
  if (!m) return fail("Utente non trovato.");
  if (m.role === "admin" && parsed.data.role !== "admin" && (await otherAdmins(ctx.marinaId, m.id)) === 0) {
    return fail("Deve restare almeno una persona con ruolo Direzione.");
  }
  await db.update(memberships).set({ role: parsed.data.role }).where(eq(memberships.id, m.id));
  await audit(ctx, "cambio ruolo", "utente", m.userId, ROLE_LABEL[parsed.data.role]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Ruolo aggiornato." };
}

export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const membershipId = formId(formData, "membershipId");
  const m = membershipId ? await loadMembership(ctx.marinaId, membershipId) : null;
  if (!m) return fail("Utente non trovato.");
  if (m.userId === ctx.user.id) return fail("Non puoi rimuovere te stesso.");
  if (m.role === "admin" && (await otherAdmins(ctx.marinaId, m.id)) === 0) return fail("Deve restare almeno una persona con ruolo Direzione.");
  await db.delete(memberships).where(eq(memberships.id, m.id));
  await audit(ctx, "rimozione utente", "utente", m.userId);
  revalidatePath("/", "layout");
  return { ok: true };
}

const resetSchema = z.object({ membershipId: f.id(), password: password() });

// La direzione può reimpostare la password solo a chi appartiene esclusivamente a questo porto: altrimenti
// otterrebbe di fatto l'accesso anche agli altri porti di quella persona, o alla sua area diportista in un altro
// porto (un account esistente si collega a un porto con la sola email, vedi addMember).
export async function resetMemberPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireMarina(ADMIN);
  const parsed = parseForm(resetSchema, formData);
  if (!parsed.ok) return parsed.state;
  const m = await loadMembership(ctx.marinaId, parsed.data.membershipId);
  if (!m) return fail("Utente non trovato.");
  const [[{ otherPorts }], [{ otherAreas }]] = await Promise.all([
    db
      .select({ otherPorts: sql<number>`count(*)::int` })
      .from(memberships)
      .where(and(eq(memberships.userId, m.userId), ne(memberships.marinaId, ctx.marinaId))),
    db
      .select({ otherAreas: sql<number>`count(*)::int` })
      .from(ownerAccess)
      .where(and(eq(ownerAccess.userId, m.userId), ne(ownerAccess.marinaId, ctx.marinaId), isNull(ownerAccess.revokedAt))),
  ]);
  if (otherPorts > 0) return fail("Questa persona lavora anche per altri porti: deve cambiare la password dal proprio account.");
  if (otherAreas > 0) return fail("Questa persona usa l'app anche come diportista di un altro porto: deve cambiare la password dal proprio account.");

  try {
    await setPassword(m.userId, parsed.data.password);
  } catch (error) {
    console.error("Reimpostazione della password non riuscita", error);
    return fail(ACCOUNT_SERVICE_DOWN);
  }
  // Chiude le sessioni aperte dell'utente (tranne quella di chi sta operando, se è lui stesso).
  await destroyUserSessions(m.userId, ctx.sessionId);
  await audit(ctx, "reimpostazione password", "utente", m.userId);
  revalidatePath("/", "layout");
  return { ok: true, message: "Password reimpostata." };
}

// ───────────────────────── Il mio account ─────────────────────────

const ownPasswordSchema = z.object({ current: f.text("Inserisci la password attuale"), password: password() });

export async function changeOwnPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireUser();
  const parsed = parseForm(ownPasswordSchema, formData);
  if (!parsed.ok) return parsed.state;
  if (!(await checkPassword(ctx.user.id, parsed.data.current))) {
    return fail("Controlla i campi evidenziati.", { current: "Password attuale non corretta." });
  }
  try {
    await setPassword(ctx.user.id, parsed.data.password);
  } catch (error) {
    console.error("Cambio della password non riuscito", error);
    return fail(ACCOUNT_SERVICE_DOWN);
  }
  await destroyUserSessions(ctx.user.id, ctx.sessionId);
  return { ok: true, message: "Password aggiornata. Le altre sessioni aperte sono state chiuse." };
}
