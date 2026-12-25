// Primary preset mapping and visible-slot selection.
import { describe, expect, it } from "vitest";
import {
  PRIMARY_SLOTS,
  primaryFdiToSlot,
  isToothVisible,
  visibleSlots,
} from "../dentition";

describe("dentition view", () => {
  it("derives the twenty primary engine slots from the preset quadrants", () => {
    expect(PRIMARY_SLOTS).toHaveLength(20);
    expect(PRIMARY_SLOTS[0]).toBe(11);
    expect(PRIMARY_SLOTS[19]).toBe(45);
  });

  it("maps primary FDI to the matching permanent slot", () => {
    expect(primaryFdiToSlot(51)).toBe(11);
    expect(primaryFdiToSlot(55)).toBe(15);
    expect(primaryFdiToSlot(85)).toBe(45);
    expect(primaryFdiToSlot(11)).toBe(11);
  });

  it("shows only the visible primary subset and never a permanent slot", () => {
    const view = { dentition: "primary" as const, visibleTeeth: ["51", "61"] };
    expect([...visibleSlots(view)].sort((a, b) => a - b)).toEqual([11, 21]);
    expect(isToothVisible(11, view)).toBe(true);
    expect(isToothVisible(55, view)).toBe(false);
    expect(isToothVisible(16, view)).toBe(false);
  });

  it("shows all twenty preset slots when no subset is supplied", () => {
    const view = { dentition: "primary" as const };
    expect(visibleSlots(view).size).toBe(20);
  });

  it("keeps all permanent slots visible", () => {
    expect(visibleSlots({ dentition: "permanent" }).size).toBe(32);
    expect(isToothVisible(48, { dentition: "permanent" })).toBe(true);
  });
});
