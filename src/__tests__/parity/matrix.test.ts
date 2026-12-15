// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

import { describe, it, expect } from "vitest";
import { svgCases, payloadCases } from "./matrix";

describe("parity matrix", () => {
  it("covers many cases across all 6 templates, deterministically", () => {
    const a = svgCases(); const b = svgCases();
    expect(a.length).toBe(b.length);
    expect(a.length).toBeGreaterThan(200);
    expect(new Set(a.map(c => c.template)).size).toBe(6);
  });
  it("payload cases are the frozen roll call, in order", () => {
    // Order is load-bearing: both conformance goldens are indexed positionally
    // against this list, so a case inserted anywhere but the END would shift
    // every later fixture's golden entry. New cases go last.
    expect(payloadCases().map(p => p.name)).toEqual([
      "empty", "edentulous", "mixed", "branches", "perio", "perio-staged", "plan",
    ]);
  });
});
