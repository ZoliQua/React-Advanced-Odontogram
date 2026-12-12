// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

// The published clinical-axis spec (`spec/axes.json`) — freshness and substance.
//
// Freshness is the same contract the FHIR terminology artifacts use:
// `SPEC_AXES_WRITE=1` (i.e. `npm run spec:axes`) rewrites the file, and a plain
// run FAILS if what is on disk differs from what the registry produces. A
// published contract that can silently go stale is worse than none, because a
// consumer has no way to tell.
//
// Substance is the part a byte-comparison cannot give: that the projection is
// faithful (every axis, every value, every gate), that nothing unserializable
// leaked, and — the assertion that ties the document to reality — that the
// payload version the spec DECLARES is the version the engine actually WRITES.
import { describe, it, expect, beforeEach } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildAxisSpec, AXIS_SPEC_VERSION } from "../spec/axisSpec";
import { AXES } from "../registry/axes";
import { LOCAL_SYSTEM } from "../fhir/codesystems";
import { PAYLOAD_VERSION } from "../state/payload";
import { __resetChartStateForTest, getStatusChart, getPlanChart, setChartMode } from "../odontogram";

const FILE = path.resolve(__dirname, "../../spec/axes.json");
const spec = buildAxisSpec();

describe("published axis spec — spec/axes.json stays in step", () => {
  it("matches the generator (run `npm run spec:axes` to refresh)", () => {
    const generated = JSON.parse(JSON.stringify(spec));
    if (process.env.SPEC_AXES_WRITE) {
      mkdirSync(path.dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify(generated, null, 2) + "\n", "utf8");
    }
    expect(existsSync(FILE), `missing ${FILE} — run: npm run spec:axes`).toBe(true);
    expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(generated);
  });
});

describe("published axis spec — the projection is faithful", () => {
  it("carries every registry axis, in the registry's own order", () => {
    expect(spec.axes.map((a) => a.id)).toEqual(AXES.map((a) => a.id));
  });

  it("is losslessly JSON-serializable — no function, no undefined hole", () => {
    // A predicate silently surviving as `undefined` (or a key present with an
    // undefined value) would make the artifact's shape depend on JSON.stringify
    // rather than on the builder. Equality after a round-trip proves neither.
    expect(JSON.parse(JSON.stringify(spec))).toEqual(spec);
    expect(JSON.stringify(spec)).not.toContain("=>");
    expect(JSON.stringify(spec)).not.toContain("function");
  });

  it("marks exactly the axes the engine gates, and no others", () => {
    const gatedInSpec = spec.axes.filter((a) => a.gated).map((a) => a.id).sort();
    const gatedInRegistry = AXES.filter((a) => a.appliesWhen).map((a) => a.id).sort();
    expect(gatedInSpec).toEqual(gatedInRegistry);
    expect(gatedInRegistry.length).toBeGreaterThan(0); // the assertion would be vacuous otherwise
  });

  it("marks exactly the UI options the engine filters, and no others", () => {
    const flat = (pick: (o: { when?: unknown; conditional?: unknown }) => unknown) =>
      AXES.flatMap((a, i) =>
        (spec.axes[i].uiOptions ?? []).map((o, j) => ({
          key: `${a.id}.${o.value}`,
          marked: Boolean(pick(a.uiOptions?.[j] ?? {})),
        })),
      );
    const fromRegistry = flat((o) => o.when).filter((e) => e.marked).map((e) => e.key);
    const fromSpec = spec.axes
      .flatMap((a) => (a.uiOptions ?? []).map((o) => ({ key: `${a.id}.${o.value}`, c: o.conditional })))
      .filter((e) => e.c)
      .map((e) => e.key);
    expect(fromSpec.sort()).toEqual(fromRegistry.sort());
    expect(fromSpec.length).toBeGreaterThan(0);
  });

  it("gives every valued axis a non-empty, duplicate-free value set", () => {
    const valued = spec.axes.filter((a) => ["enum", "set", "surfaceSet", "restoration"].includes(a.kind));
    expect(valued.length).toBeGreaterThan(0);
    for (const a of valued) {
      expect(a.values, `${a.id} has no values`).toBeDefined();
      const ids = (a.values ?? []).map((v) => v.id);
      expect(ids.length, `${a.id} has an empty value set`).toBeGreaterThan(0);
      expect(new Set(ids).size, `${a.id} has duplicate value ids`).toBe(ids.length);
      for (const v of a.values ?? []) {
        expect(v.coding.local, `${a.id}.${v.id} has no local code`).toBeTruthy();
        expect(v.coding.display, `${a.id}.${v.id} has no display`).toBeTruthy();
      }
    }
  });

  it("names a skipValue that the axis actually allows", () => {
    const withSkip = spec.axes.filter((a) => a.skipValue !== undefined);
    expect(withSkip.length).toBeGreaterThan(0);
    for (const a of withSkip) {
      expect((a.values ?? []).map((v) => v.id), `${a.id}.skipValue is not one of its values`).toContain(a.skipValue);
    }
  });

  it("gives every axis a unique id and a field to read", () => {
    const ids = spec.axes.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of spec.axes) {
      expect(a.field, `${a.id} has no field`).toBeTruthy();
      expect(a.finding.local, `${a.id} has no finding code`).toBeTruthy();
    }
  });
});

describe("published axis spec — header values are real, not restated", () => {
  beforeEach(() => { __resetChartStateForTest(); });

  it("declares the payload version the engine actually writes", () => {
    // The point of the PAYLOAD_VERSION constant: this assertion would pass
    // vacuously if the spec simply repeated a third hand-written literal.
    expect(spec.payloadVersion).toBe(PAYLOAD_VERSION);
    expect(getStatusChart().version).toBe(spec.payloadVersion);
    setChartMode("plan");
    expect(getPlanChart().version).toBe(spec.payloadVersion);
  });

  it("declares the engine's own local code system", () => {
    expect(spec.localSystem).toBe(LOCAL_SYSTEM);
    expect(spec.localSystem).toMatch(/^https:\/\//);
  });

  it("declares a spec-format version independent of the package version", () => {
    expect(spec.specVersion).toBe(AXIS_SPEC_VERSION);
    expect(spec.specVersion).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("tells a reader it is generated, and warns about the unpublished gates", () => {
    expect(spec.notice).toContain("npm run spec:axes");
    expect(spec.gatingNote).toMatch(/not published/i);
    expect(spec.gatingNote).toMatch(/never assume/i);
  });
});
