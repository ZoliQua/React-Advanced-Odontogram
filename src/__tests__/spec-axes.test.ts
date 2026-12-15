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
import { LOCAL_SYSTEM, LOCAL_VALUE_MAPS } from "../fhir/codesystems";
import { valueConcept } from "../fhir/primitives";
import { PLAN_SERVICE_AXES } from "../fhir/toFhirPlan";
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


describe("published axis spec — the value groups are complete and unambiguous", () => {
  // `axes[].values` covers only the groups an axis owns. Three groups have no
  // axis at all, and their codes used to appear nowhere in this document — a
  // consumer writing those components had to reconstruct them from the
  // CodeSystem, where a code in several groups keeps one group's display and
  // scatters the rest as unordered designations.
  it("publishes every group the exporter can decode a value from", () => {
    expect(Object.keys(spec.valueGroups).sort()).toEqual(Object.keys(LOCAL_VALUE_MAPS).sort());
  });

  it("agrees with every group an axis also owns", () => {
    // The overlap is published twice on purpose, so a consumer reads one map.
    // Asserted, so the two copies cannot drift.
    for (const axis of spec.axes) {
      if (!axis.valueGroup || !axis.values) continue;
      const group = spec.valueGroups[axis.valueGroup];
      expect(group, axis.id).toBeTruthy();
      for (const v of axis.values) {
        expect(group[v.id], `${axis.id}/${v.id}`).toEqual(v.coding);
      }
    }
  });

  it("covers the three groups that have no axis", () => {
    const axisOwned = new Set(spec.axes.map((a) => a.valueGroup).filter(Boolean));
    const orphans = Object.keys(spec.valueGroups).filter((g) => !axisOwned.has(g)).sort();
    expect(orphans).toEqual(["fillingDefect", "fillingSurfaces", "radiographicDepth"]);
    for (const g of orphans) expect(Object.keys(spec.valueGroups[g]).length, g).toBeGreaterThan(0);
  });

  it("gives a per-group display where the CodeSystem alone would be ambiguous", () => {
    // The reachable case: `radiographicDepth`'s `none`. The published payload
    // schema admits it, the exporter emits a component for it, and the
    // CodeSystem hands back `toothSelection`'s display for that code instead.
    expect(spec.valueGroups.radiographicDepth.none.display).not.toBe(
      spec.valueGroups.toothSelection.none.display,
    );
    // …and the same code really does mean different things in different groups,
    // which is why the per-group map is the one to read.
    expect(spec.valueGroups.orthoDrift.mesial.display).not.toBe(
      spec.valueGroups.fillingSurfaces.mesial.display,
    );
  });

  it("flags exactly the axes a planned change becomes a service request for", () => {
    // The flag is the one thing about an axis that its own shape does not say:
    // the plan chart can differ on ANY axis, and only an intervention becomes a
    // ServiceRequest. Read from the exporter's own list rather than restated.
    for (const axis of spec.axes) {
      expect(axis.planService, axis.id).toBe(
        PLAN_SERVICE_AXES.includes(axis.id) ? true : undefined,
      );
    }
    expect(spec.axes.filter((a) => a.planService).length).toBe(PLAN_SERVICE_AXES.length);
  });

  it("names a real axis for every plan service id", () => {
    // `appendPlanServiceRequests` filters AXES by this list, so an id naming no
    // axis does nothing at all and says nothing about it. Before the flag was
    // published that was invisible; the count above only matches when every id
    // lands, so this states plainly what it is matching.
    const ids = new Set(AXES.map((a) => a.id));
    expect(PLAN_SERVICE_AXES.filter((id) => !ids.has(id))).toEqual([]);
  });

  it("decodes to exactly what the exporter writes", () => {
    // Joins the published map to the exporter: `valueConcept` is what builds a
    // component's code, so the published display has to be the one it emits.
    for (const [group, values] of Object.entries(spec.valueGroups)) {
      for (const [id, coding] of Object.entries(values)) {
        const cc = valueConcept(group, id);
        expect(cc.coding?.[0], `${group}/${id}`).toEqual({
          system: spec.localSystem, code: coding.local, display: coding.display,
        });
        expect(cc.text, `${group}/${id}`).toBe(coding.display);
      }
    }
  });
});
