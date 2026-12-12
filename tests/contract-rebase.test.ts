import { describe, expect, it } from "vitest";
import { rebaseInstalments } from "@/lib/contract-rebase";

const rata = (id: string, grossCents: number, paidCents: number, dueDate: string) => ({ id, grossCents, paidCents, dueDate });

describe("rate di un contratto attivo modificato", () => {
  it("le rate non incassate si dividono il nuovo importo, quelle incassate restano", () => {
    const plan = rebaseInstalments([rata("a", 1000_00, 1000_00, "2026-01-01"), rata("b", 1000_00, 0, "2026-04-01"), rata("c", 1000_00, 0, "2026-07-01")], 3501_00);
    expect(plan.updates).toEqual([
      { id: "b", grossCents: 1250_50 },
      { id: "c", grossCents: 1250_50 },
    ]);
    expect(plan.cancel).toEqual([]);
    expect(plan.extraCents).toBe(0);
    expect(plan.refundCents).toBe(0);
  });

  it("tutto incassato e importo più alto: un addebito per la differenza", () => {
    const plan = rebaseInstalments([rata("a", 2000_00, 2000_00, "2026-01-01")], 2300_00);
    expect(plan.extraCents).toBe(300_00);
    expect(plan.updates).toEqual([]);
  });

  it("importo sotto il già incassato: le rate aperte si annullano e resta il rimborso", () => {
    const plan = rebaseInstalments([rata("a", 1000_00, 1000_00, "2026-01-01"), rata("b", 1000_00, 0, "2026-04-01")], 800_00);
    expect(plan.cancel).toEqual(["b"]);
    expect(plan.refundCents).toBe(200_00);
  });

  it("una rata incassata in parte resta com'è", () => {
    const plan = rebaseInstalments([rata("a", 1000_00, 300_00, "2026-01-01"), rata("b", 1000_00, 0, "2026-04-01")], 2500_00);
    expect(plan.updates).toEqual([{ id: "b", grossCents: 1500_00 }]);
  });
});
