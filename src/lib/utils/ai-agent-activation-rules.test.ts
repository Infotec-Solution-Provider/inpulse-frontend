import { describe, expect, it } from "vitest";
import type { AiAgentActivationRule, AiAgentTriggerInput } from "@/lib/sdk-local";
import {
  buildReceptiveSettings,
  convertLegacyActivationRules,
  getActivationConditionError,
  toActivationRuleDrafts,
} from "./ai-agent-activation-rules";

const timezone = "America/Sao_Paulo";
const simpleTriggers: AiAgentTriggerInput[] = [
  { type: "KEYWORD", config: { keywords: ["Segunda via"] } },
  { type: "MESSAGE_DURING_HOURS", config: { timezone, startTime: "22:00", endTime: "06:00" } },
  { type: "ALWAYS" },
  { type: "RESPONSE_TIMEOUT", config: { timeoutMinutes: 5 } },
];
const combinedRules: AiAgentActivationRule[] = [
  { operator: "ALL", conditions: [{ type: "KEYWORD", keywords: ["Segunda via"] }, { type: "CHANNEL", channelIds: [17] }] },
  { operator: "ANY", conditions: [{ type: "SCHEDULE", daysOfWeek: [1], timezone }, { type: "SECTOR", sectorIds: [9] }] },
];

describe("agent activation rule editor", () => {
  it("converts a keyword and an overnight schedule into separate rules", () => {
    expect(convertLegacyActivationRules(simpleTriggers)).toEqual([
      { draftId: 1, operator: "ALL", conditions: [{ type: "KEYWORD", keywords: ["Segunda via"] }] },
      { draftId: 2, operator: "ALL", conditions: [{
        type: "SCHEDULE", daysOfWeek: [0, 1, 2, 3, 4, 5, 6], timezone, startTime: "22:00", endTime: "06:00",
      }] },
    ]);
  });

  it("serializes combined rules without editor IDs or simultaneous legacy triggers", () => {
    expect(buildReceptiveSettings({
      enabled: true, combined: true, rules: toActivationRuleDrafts(combinedRules), triggers: simpleTriggers, originalRules: null,
    })).toEqual({ triggers: [], activationRules: combinedRules });
  });

  it("requires explicit days when a legacy schedule is incomplete", () => {
    const [rule] = convertLegacyActivationRules([{ type: "MESSAGE_DURING_HOURS", config: { timezone } }]);
    expect(getActivationConditionError(rule.conditions[0])).toBe("Selecione ao menos um dia da semana.");
  });

  it("omits unchanged combined rules on unrelated edits even with saved IDs absent from the catalog", () => {
    const rulesWithOldIds: AiAgentActivationRule[] = [
      { conditions: [{ type: "CHANNEL", channelIds: [99] }], operator: "ALL" },
    ];
    expect(buildReceptiveSettings({
      enabled: true, combined: true, rules: toActivationRuleDrafts(rulesWithOldIds), triggers: [], originalRules: rulesWithOldIds,
    })).toEqual({});
  });

  it("clears combined rules when switching to simple triggers or turning receptive mode off", () => {
    const draft = { rules: toActivationRuleDrafts(combinedRules), triggers: simpleTriggers, originalRules: combinedRules };
    expect(buildReceptiveSettings({ ...draft, enabled: true, combined: false }))
      .toEqual({ triggers: simpleTriggers, activationRules: null });
    expect(buildReceptiveSettings({ ...draft, enabled: false, combined: true }))
      .toEqual({ triggers: [], activationRules: null });
  });

  it("does not request clearing rules from an editor opened in simple mode", () => {
    const draft = { combined: false, rules: [], triggers: simpleTriggers, originalRules: null };
    expect(buildReceptiveSettings({ ...draft, enabled: true })).toEqual({ triggers: simpleTriggers });
    expect(buildReceptiveSettings({ ...draft, enabled: false })).toEqual({ triggers: [] });
  });

  it("allows whole-day and overnight schedules and flags one-sided hours or missing days", () => {
    const schedule = { type: "SCHEDULE" as const, daysOfWeek: [1], timezone };
    expect(getActivationConditionError(schedule)).toBeUndefined();
    expect(getActivationConditionError({ ...schedule, startTime: "22:00", endTime: "03:00" })).toBeUndefined();
    expect(getActivationConditionError({ ...schedule, startTime: "22:00" })).toBeTruthy();
    expect(getActivationConditionError({ ...schedule, daysOfWeek: [] })).toBeTruthy();
  });
});
