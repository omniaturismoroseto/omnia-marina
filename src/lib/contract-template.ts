// Contratto su misura: tutto il testo del contratto stampato è un modello che il porto scrive in Impostazioni → Contratto.
// I dati di ogni contratto entrano dai campi tra graffe; qualche segno a inizio riga dà la forma (titolo, articoli, elenchi).
// Funzioni pure (le usano la stampa, le impostazioni nel browser e i test).

import { CONTRACT_APPROVAL_TEMPLATE, CONTRACT_PARTS, CONTRACT_TERMS_TEMPLATE, type ContractPartKey } from "./contract-texts";

export interface TemplateField {
  key: string;
  label: string;
  /** Riquadro o tabella: va da solo su una riga. */
  block?: boolean;
  group: "Porto" | "Cliente e barca" | "Contratto" | "Importi" | "Riquadri";
}

export const TEMPLATE_FIELDS: TemplateField[] = [
  { key: "locatore", label: "ragione sociale della società (o nome del porto)", group: "Porto" },
  { key: "sede", label: "«con sede in Città alla Via…», se indicati", group: "Porto" },
  { key: "piva", label: "«, P. IVA …», se indicata", group: "Porto" },
  { key: "porto", label: "nome del porto", group: "Porto" },
  { key: "luogo", label: "città del porto (per «…, lì»)", group: "Porto" },
  { key: "conduttore", label: "dati completi del cliente (persona o società), fino a «di seguito denominato Conduttore»", group: "Cliente e barca" },
  { key: "cliente", label: "nome del cliente", group: "Cliente e barca" },
  { key: "codice_fiscale", label: "codice fiscale del cliente", group: "Cliente e barca" },
  { key: "unita", label: "dati completi della barca (nome, matricola, cantiere, misure, motore, assicurazione)", group: "Cliente e barca" },
  { key: "barca", label: "nome della barca", group: "Cliente e barca" },
  { key: "misure", label: "lunghezza × larghezza della barca", group: "Cliente e barca" },
  { key: "numero", label: "numero del contratto (BOZZA per le bozze)", group: "Contratto" },
  { key: "tipo", label: "tipo di contratto (annuale, stagionale…)", group: "Contratto" },
  { key: "posto", label: "codice del posto barca", group: "Contratto" },
  { key: "inizio", label: "data di inizio", group: "Contratto" },
  { key: "fine", label: "data di fine", group: "Contratto" },
  { key: "titolo_spazi", label: "«– di area all'aperto per …» se ci sono sosta a terra, posti auto o carrello", group: "Contratto" },
  { key: "data_firma", label: "data di firma (o una riga da compilare)", group: "Contratto" },
  { key: "canone_posto", label: "canone del posto barca", group: "Importi" },
  { key: "canone", label: "canone totale (posto e altri spazi)", group: "Importi" },
  { key: "spese_totale", label: "totale di spese e servizi", group: "Importi" },
  { key: "totale", label: "totale del contratto", group: "Importi" },
  { key: "iva", label: "aliquota IVA del contratto", group: "Importi" },
  { key: "pagamento", label: "«alle scadenze di seguito indicate» o «e contestualmente alla stipula del presente contratto»", group: "Importi" },
  { key: "scadenze", label: "frase con le scadenze di pagamento (vuota se si paga alla firma)", group: "Importi" },
  { key: "spese", label: "frase con spese di gestione, quota rifiuti e servizi del contratto", group: "Importi" },
  { key: "sintesi", label: "riquadro «In sintesi» (posto, unità, periodo, importi, rate)", block: true, group: "Riquadri" },
  { key: "elenco_spazi", label: "elenco del posto barca e degli altri spazi con le date", block: true, group: "Riquadri" },
  { key: "tabella_canone", label: "tabella degli importi del canone", block: true, group: "Riquadri" },
  { key: "firme", label: "righe delle firme (Conduttore e Locatore)", block: true, group: "Riquadri" },
];

export const BLOCK_FIELDS = new Set(TEMPLATE_FIELDS.filter((f) => f.block).map((f) => f.key));

/** Testo di una parte fissa del vecchio modulo (scelta del porto o predefinita). */
function part(texts: Record<string, string>, key: ContractPartKey) {
  return texts[key]?.trim() || CONTRACT_PARTS.find((p) => p.key === key)!.text;
}

/**
 * Il modello di partenza: lo stesso contratto che l'app stampava, con le parti già scritte dal porto (testi, condizioni dal 4,
 * approvazione specifica). Senza argomenti è il modello originale («Ripristina il modello»).
 */
export function defaultContractTemplate(
  input: { texts?: Record<string, string> | null; terms?: string | null; approval?: string | null; summary?: boolean } = {},
): string {
  const texts = input.texts ?? {};
  const terms = (input.terms ?? CONTRACT_TERMS_TEMPLATE).replace(/\r\n/g, "\n").trim();
  const approval = (input.approval ?? CONTRACT_APPROVAL_TEMPLATE).replace(/\r\n/g, "\n").trim();
  const lines = [
    `# ${part(texts, "title")}{titolo_spazi}`,
    ...(input.summary === false ? [] : ["{sintesi}"]),
    "",
    part(texts, "opening"),
    part(texts, "lessor"),
    `## ${part(texts, "verb")}`,
    "{conduttore}",
    "{unita}",
    "",
    `1) ${part(texts, "art1")}`,
    "{elenco_spazi}",
    `2) ${part(texts, "art2")}`,
    "{tabella_canone}",
    "{scadenze}",
    `3) {spese} ${part(texts, "art3")}`,
    ...(terms ? [terms] : []),
    "",
    "{luogo}, lì {data_firma}",
    "{firme}",
    ...(approval ? ["", approval, "{firme}"] : []),
  ];
  return lines.join("\n");
}

export type TemplateLine =
  | { kind: "space" }
  | { kind: "block"; field: string }
  | { kind: "title" | "center" | "article" | "item" | "text"; number?: string; pieces: TemplatePiece[] };

export type TemplatePiece = { kind: "text"; text: string; bold: boolean } | { kind: "field"; field: string; bold: boolean };

/** Testo di una riga in pezzi: testo, **grassetto** e campi tra graffe. */
export function splitPieces(text: string): TemplatePiece[] {
  const pieces: TemplatePiece[] = [];
  text.split("**").forEach((chunk, i) => {
    const bold = i % 2 === 1;
    for (const bit of chunk.split(/(\{\w+\})/)) {
      if (!bit) continue;
      const m = /^\{(\w+)\}$/.exec(bit);
      pieces.push(m ? { kind: "field", field: m[1], bold } : { kind: "text", text: bit, bold });
    }
  });
  return pieces;
}

/**
 * Il modello riga per riga. «# » titolo, «## » riga al centro in grassetto, «4)» articolo con il numero in grassetto, «- » voce di
 * elenco, riga vuota = spazio; un campo riquadro da solo su una riga è un riquadro.
 */
export function parseTemplate(template: string): TemplateLine[] {
  const out: TemplateLine[] = [];
  for (const raw of template.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      if (out.length && out[out.length - 1].kind !== "space") out.push({ kind: "space" });
      continue;
    }
    const block = /^\{(\w+)\}$/.exec(line);
    if (block && BLOCK_FIELDS.has(block[1])) {
      out.push({ kind: "block", field: block[1] });
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^##\s+(.*)$/.exec(line))) out.push({ kind: "center", pieces: splitPieces(m[1]) });
    else if ((m = /^#\s+(.*)$/.exec(line))) out.push({ kind: "title", pieces: splitPieces(m[1]) });
    else if ((m = /^(\d+\))\s*(.*)$/.exec(line))) out.push({ kind: "article", number: m[1], pieces: splitPieces(m[2]) });
    else if ((m = /^[-–]\s+(.*)$/.exec(line))) out.push({ kind: "item", pieces: splitPieces(m[1]) });
    else out.push({ kind: "text", pieces: splitPieces(line) });
  }
  return out;
}

/** Campi scritti nel modello che l'app non conosce (per avvisare in Impostazioni). */
export function unknownFields(template: string): string[] {
  const known = new Set(TEMPLATE_FIELDS.map((f) => f.key));
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => !known.has(k)))];
}
