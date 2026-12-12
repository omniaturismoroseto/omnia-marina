import { describe, expect, it } from "vitest";
import { defaultContractTemplate, parseTemplate, splitPieces, unknownFields } from "@/lib/contract-template";
import { CONTRACT_TERMS_TEMPLATE } from "@/lib/contract-texts";

describe("contratto su misura", () => {
  it("il modello di partenza ha titolo, riquadri e condizioni, e nessun campo sconosciuto", () => {
    const t = defaultContractTemplate();
    const lines = parseTemplate(t);
    expect(lines[0].kind).toBe("title");
    expect(lines.filter((l) => l.kind === "block").map((l) => (l.kind === "block" ? l.field : ""))).toEqual([
      "sintesi",
      "elenco_spazi",
      "tabella_canone",
      "firme",
      "firme",
    ]);
    expect(t).toContain(CONTRACT_TERMS_TEMPLATE.split("\n")[0]);
    expect(unknownFields(t)).toEqual([]);
  });

  it("riprende i testi già scritti dal porto e toglie la sintesi se era spenta", () => {
    const t = defaultContractTemplate({ texts: { title: "Contratto di ormeggio" }, terms: "4) Patto unico.", approval: "", summary: false });
    expect(t.startsWith("# Contratto di ormeggio{titolo_spazi}")).toBe(true);
    expect(t).toContain("4) Patto unico.");
    expect(t).not.toContain("{sintesi}");
    expect(t.match(/\{firme\}/g)).toHaveLength(1);
  });

  it("righe: articoli, elenchi, righe al centro, spazi e grassetto", () => {
    const lines = parseTemplate("## cede in locazione\n\n\n5) Il **posto** {posto} è dato.\n- prima voce\n{firme}\ntesto {firme} in riga");
    expect(lines.map((l) => l.kind)).toEqual(["center", "space", "article", "item", "block", "text"]);
    const art = lines[2];
    expect(art.kind === "article" && art.number).toBe("5)");
    expect(splitPieces("Il **posto {posto}** è")).toEqual([
      { kind: "text", text: "Il ", bold: false },
      { kind: "text", text: "posto ", bold: true },
      { kind: "field", field: "posto", bold: true },
      { kind: "text", text: " è", bold: false },
    ]);
  });

  it("segnala i campi che l'app non conosce", () => {
    expect(unknownFields("{posto} {pippo} {pippo}")).toEqual(["pippo"]);
  });
});
