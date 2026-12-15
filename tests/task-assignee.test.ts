import { describe, expect, it } from "vitest";
import { EVERYONE_TARGET, isForMe, notifiedUsers, notifiesOnCreate, parseTarget, targetLabel, targetValue } from "@/lib/task-assignee";

const ID = "0b1c2d3e-4f50-4617-8899-aabbccddeeff";

describe("destinatari delle segnalazioni", () => {
  it("legge e riscrive il campo «A chi»", () => {
    expect(parseTarget("tutti")).toEqual(EVERYONE_TARGET);
    expect(parseTarget("")).toEqual(EVERYONE_TARGET);
    expect(parseTarget("ruolo:banchina")).toEqual({ role: "banchina", userId: null });
    expect(parseTarget(`persona:${ID}`)).toEqual({ role: null, userId: ID });
    expect(parseTarget("ruolo:capitano")).toBeNull();
    expect(parseTarget("persona:x")).toBeNull();
    expect(targetValue({ role: "ufficio", userId: null })).toBe("ruolo:ufficio");
    expect(targetValue({ role: null, userId: ID })).toBe(`persona:${ID}`);
    expect(targetValue(EVERYONE_TARGET)).toBe("tutti");
  });

  it("dice a chi riguarda", () => {
    const me = { userId: "me", role: "banchina" as const };
    expect(isForMe({ assigneeRole: null, assigneeId: null, createdBy: "altro" }, me)).toBe(true);
    expect(isForMe({ assigneeRole: "banchina", assigneeId: null, createdBy: "altro" }, me)).toBe(true);
    expect(isForMe({ assigneeRole: "ufficio", assigneeId: null, createdBy: "altro" }, me)).toBe(false);
    expect(isForMe({ assigneeRole: "ufficio", assigneeId: null, createdBy: "me" }, me)).toBe(true);
    expect(isForMe({ assigneeRole: null, assigneeId: "me", createdBy: "altro" }, me)).toBe(true);
    expect(isForMe({ assigneeRole: null, assigneeId: "lui", createdBy: "altro" }, me)).toBe(false);
  });

  it("avvisa per le urgenti e per quelle indirizzate, mai chi scrive", () => {
    expect(notifiesOnCreate("normale", EVERYONE_TARGET)).toBe(false);
    expect(notifiesOnCreate("alta", EVERYONE_TARGET)).toBe(true);
    expect(notifiesOnCreate("bassa", { role: "banchina", userId: null })).toBe(true);
    const members = [
      { userId: "dir", role: "admin" as const },
      { userId: "uff", role: "ufficio" as const },
      { userId: "op1", role: "banchina" as const },
      { userId: "op2", role: "banchina" as const },
    ];
    expect(notifiedUsers(members, { role: "banchina", userId: null }, "dir")).toEqual(["op1", "op2"]);
    expect(notifiedUsers(members, { role: null, userId: "uff" }, "dir")).toEqual(["uff"]);
    expect(notifiedUsers(members, EVERYONE_TARGET, "op1")).toEqual(["dir", "uff", "op2"]);
    expect(targetLabel({ role: "banchina", userId: null })).toBe("Operatori di banchina");
    expect(targetLabel({ role: null, userId: "uff", userName: "Anna" })).toBe("Anna");
    expect(targetLabel(EVERYONE_TARGET)).toBeNull();
  });
});
