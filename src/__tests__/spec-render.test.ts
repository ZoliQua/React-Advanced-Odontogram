// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

// The published render contract (`spec/render.json`).
//
// `geometry/` publishes the drawings, `anatomy.json` says where each goes, and
// this says which parts of one a finding shows. It is the only `spec/` artifact
// derived by RUNNING the thing it describes rather than reading a registry, so
// the tests below are mostly about that derivation being sound: that probing a
// reused SVG node gives the same answer as a fresh one, that the severity ramp
// read off one surface holds on all of them, and that a consumer composing the
// published rules reproduces the published vectors.
//
// That last one is the point of the file. The rules describe findings one at a
// time; a chart is findings together. The resolver below is the reference
// composition, written against the document alone, and it has to land on the
// engine's own output for all twenty-five vectors in both views.
import { describe, it, expect } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildRenderSpec, renderProbes, renderVectors, resolveVisible, RENDER_SPEC_VERSION,
  type RenderLayer, type RenderSpec, type ProbeState, type ToothViewId,
} from "../spec/renderSpec";
import { __parseSvgForTest, __renderActiveLayersOnNode, __renderActiveLayers } from "../odontogram";

const FILE = path.resolve(__dirname, "../../spec/render.json");
const GEOMETRY_INDEX = path.resolve(__dirname, "../../spec/geometry/index.json");

// See parity.test.ts: `import.meta.url` is captured in a variable because Vite
// rewrites `new URL("literal", import.meta.url)` as its asset-URL syntax.
const testFileUrl = import.meta.url;
const templateText = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../assets/teeth-svgs/measured/${name}.svg`, testFileUrl)), "utf8");

const TEMPLATES: Record<ToothViewId, string> = { front: "14", occlusal: "14_occl" };

/** Drop the empty strings `collectActiveLayers` returns for an unstyled element. */
const toLayer = (l: { id: string; opacity: string; cls: string }): RenderLayer => ({
  id: l.id,
  ...(l.opacity ? { opacity: l.opacity } : {}),
  ...(l.cls ? { class: l.cls } : {}),
});

// One parsed node per view, reused across every probe — which is how the live
// app renders (one persistent node per tooth) and roughly two thousand SVG
// parses cheaper. The reuse is cross-checked against fresh parses below.
const nodes: Record<ToothViewId, unknown> = {
  front: __parseSvgForTest(templateText(TEMPLATES.front)),
  occlusal: __parseSvgForTest(templateText(TEMPLATES.occlusal)),
};
// Memoised: the generator asks for each context's and each seed's baseline once
// per probe, which is the same few dozen states a few hundred times over.
const rendered = new Map<string, RenderLayer[]>();
const probe = (view: ToothViewId, state: ProbeState): RenderLayer[] => {
  const key = `${view}\u0000${JSON.stringify(state)}`;
  let hit = rendered.get(key);
  if (!hit) {
    hit = __renderActiveLayersOnNode(nodes[view], 14, state as Record<string, unknown>).map(toLayer);
    rendered.set(key, hit);
  }
  return hit;
};

const spec: RenderSpec = buildRenderSpec(probe);

describe("published render spec — spec/render.json stays in step", () => {
  it("matches the generator (run `npm run spec:render` to refresh)", () => {
    const generated = JSON.parse(JSON.stringify(spec));
    if (process.env.SPEC_RENDER_WRITE) {
      mkdirSync(path.dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify(generated, null, 2) + "\n", "utf8");
    }
    expect(existsSync(FILE), `missing ${FILE} — run: npm run spec:render`).toBe(true);
    expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(generated);
  });

  it("declares the document shape version", () => {
    expect(spec.specVersion).toBe(RENDER_SPEC_VERSION);
  });

  it("probes templates the geometry actually publishes", () => {
    // A probe template the geometry does not carry would publish rules naming
    // elements no consumer can find.
    const index = JSON.parse(readFileSync(GEOMETRY_INDEX, "utf8")) as { templates: { template: string }[] };
    const drawn = new Set(index.templates.map((t) => t.template));
    expect(drawn.has(spec.views.front.probeTemplate)).toBe(true);
    expect(drawn.has(spec.views.occlusal.probeTemplate)).toBe(true);
  });

  it("probes a template that carries every switchable element of its view", () => {
    // The rules are derived from ONE template per view. A switchable element
    // some other template has and the probe template does not would have no
    // rule at all — it would be clearable, never clearable back on, and a
    // consumer would simply never draw it. Molar template 16 fails this: it
    // carries no milk-tooth artwork, because a molar has no deciduous
    // predecessor.
    const switchable = new Set(spec.clearLayers);
    const index = JSON.parse(readFileSync(GEOMETRY_INDEX, "utf8")) as { templates: { template: string }[] };
    const idsOf = (template: string) => {
      const doc = JSON.parse(
        readFileSync(path.resolve(__dirname, `../../spec/geometry/${template}.json`), "utf8"),
      ) as { layers: { id?: string }[]; shapes: { id?: string }[] };
      return [...doc.layers, ...doc.shapes].map((e) => e.id).filter((id): id is string => !!id);
    };
    for (const viewId of ["front", "occlusal"] as ToothViewId[]) {
      const probeIds = new Set(idsOf(spec.views[viewId].probeTemplate));
      const siblings = index.templates
        .map((t) => t.template)
        .filter((t) => (viewId === "occlusal" ? t.endsWith("_occl") : !t.endsWith("_occl")));
      for (const template of siblings) {
        const missing = idsOf(template).filter((id) => switchable.has(id) && !probeIds.has(id));
        expect(missing, `${viewId}: ${template} has switchable ids ${spec.views[viewId].probeTemplate} lacks`).toEqual([]);
      }
    }
  });
});

describe("published render spec — the derivation itself", () => {
  it("gives the same answer on a reused node as on a fresh one", () => {
    // The whole document is probed on ONE reused node. If a render left residue
    // behind, every rule after it would be wrong — so a sample of the sharpest
    // states is re-rendered on freshly parsed nodes and must agree exactly.
    const text = templateText(TEMPLATES.front);
    const sharp: ProbeState[] = [
      {},
      { restorationType: "crown", restorationMaterial: "telescope" },
      { toothSubstrate: "broken", brokenMesial: true, brokenDistal: true },
      { toothSelection: "implant", periImplant: "peri-implantitis-moderate" },
      { pulpDx: "reversible-pulpitis" },
      { pulpDx: "necrosis" },
      { caries: ["caries-occlusal"], cariesSeverity: { occlusal: 6 } },
      { toothSelection: "milktooth", pulpDx: "necrosis" },
    ];
    for (const state of sharp) {
      const fresh = __renderActiveLayers(text, 14, state as Record<string, unknown>).map(toLayer);
      expect(probe("front", state), `reused node diverged on ${JSON.stringify(state)}`).toEqual(fresh);
    }
  });

  it("reads the severity ramp off a surface that behaves like the rest", () => {
    // The ramp is published once, from one surface. That is only honest if
    // every other surface agrees — otherwise a consumer applies the occlusal
    // opacities to a mesial lesion.
    const drawn = (surface: string) =>
      probe("front", { caries: [`caries-${surface}`] }).some((l) => l.id === `caries-${surface}`);
    // `caries-lingual` exists only on the occlusal templates — on a buccal
    // aspect the lingual surface is behind the tooth. Asserting it here would
    // be asserting the absence, which the geometry suite already owns.
    const surfaces = ["buccal", "lingual", "mesial", "distal"].filter(drawn);
    expect(surfaces).not.toEqual([]);
    for (const surface of surfaces) {
      for (const [severity, expected] of Object.entries(spec.severity.primary)) {
        const got = probe("front", {
          caries: [`caries-${surface}`], cariesSeverity: { [surface]: Number(severity) },
        }).find((l) => l.id === `caries-${surface}`);
        expect({ ...got, id: expected.id }, `primary caries, ${surface} @ ${severity}`).toEqual(expected);
      }
      for (const [severity, expected] of Object.entries(spec.severity.recurrent)) {
        const got = probe("front", {
          caries: [`caries-${surface}`], cariesSeverity: { [surface]: Number(severity) },
          fillingSurfaces: [surface], fillingSurfaceMaterials: { [surface]: "amalgam" },
        }).find((l) => l.id === `subcaries-${surface}`);
        expect({ ...got, id: expected.id }, `recurrent caries, ${surface} @ ${severity}`).toEqual(expected);
      }
    }
  });

  it("publishes the recurrent-caries and defect markers as material-independent", () => {
    // Both are probed with ONE filling material and published without it, so a
    // gic filling and an amalgam one get the same marker. That is a claim about
    // the renderer, checked here rather than taken on trust -- keying the rules
    // on the material would have been the safe-looking choice and would have
    // silenced them for three materials out of four.
    for (const surface of ["occlusal", "mesial"]) {
      const marker = (extra: ProbeState, material: string) =>
        probe("front", {
          fillingSurfaces: [surface],
          fillingSurfaceMaterials: { [surface]: material },
          ...extra,
        }).filter((l) => l.id === `subcaries-${surface}` || l.id === `defect-${surface}`);
      for (const material of ["composite", "gic", "temporary"]) {
        expect(marker({ caries: [`caries-${surface}`] }, material))
          .toEqual(marker({ caries: [`caries-${surface}`] }, "amalgam"));
        expect(marker({ fillingDefect: { [surface]: "marginal" } }, material))
          .toEqual(marker({ fillingDefect: { [surface]: "marginal" } }, "amalgam"));
      }
    }
  });

  it("publishes a restoration's suppressions as material-independent", () => {
    // A fixed restoration on an implant hides the attachment the prosthesis
    // drew. That rule is probed with ONE material and published without it, so
    // the claim is that a gold crown suppresses the locator exactly as a
    // zirconia one does. If it did not, the published rule would be right for
    // zirconia and wrong for seven materials.
    for (const prosthesis of ["locator", "bar", "healing-abutment"]) {
      const under = (material: string) =>
        probe("front", { toothSelection: "implant", prosthesis, restorationType: "crown", restorationMaterial: material })
          .filter((l) => l.id.startsWith("implant-"))
          .map((l) => l.id);
      for (const material of ["gold", "metal-ceramic", "telescope", "temporary"]) {
        expect(under(material), `${prosthesis} under a ${material} crown`).toEqual(under("zircon"));
      }
    }
  });

  it("probes every axis value the registry declares", () => {
    // The probe set is generated from the registries, so this is really a check
    // that the six composed axes are the only ones excluded — a seventh added
    // to that list would silently stop being published.
    const probed = new Set(renderProbes().flatMap((p) => Object.keys(p.axes)));
    const unprobed = ["mobility", "endo", "apicalDx", "periapicalType", "prosthesis", "rootCaries", "periImplant", "wearEdge", "orthoDrift"]
      .filter((field) => !probed.has(field));
    expect(unprobed).toEqual([]);
    expect(probed.has("restorationType")).toBe(true);
    expect(probed.has("fillingSurfaceMaterials")).toBe(true);
  });
});

describe("published render spec — the rules compose into the vectors", () => {
  for (const viewId of ["front", "occlusal"] as ToothViewId[]) {
    it(`reproduces every ${viewId} vector from the rules alone`, () => {
      const view = spec.views[viewId];
      for (const vector of view.vectors) {
        // Compared as sets: the vectors keep the engine's document order and a
        // resolver rebuilding visibility from rules has no reason to reproduce
        // it. What must match is WHICH elements are visible and HOW they are
        // styled; the drawing order is the geometry's, not this document's.
        const expected = [...vector.layers].sort((a, b) => a.id.localeCompare(b.id));
        const got = [...resolveVisible(view, vector.state, spec.severity).values()]
          .sort((a, b) => a.id.localeCompare(b.id));
        expect(got, `${viewId}/${vector.name}`).toEqual(expected);
      }
    });
  }

  it("covers the states that only interact", () => {
    // The vectors earn their place by combining findings. A list of single-axis
    // states would be the rules over again and would prove nothing about them.
    const names = renderVectors().map((v) => v.name);
    expect(names.length).toBeGreaterThanOrEqual(25);
    expect(new Set(names).size).toBe(names.length);
    const multiAxis = renderVectors().filter((v) => Object.keys(v.state).length > 1);
    expect(multiAxis.length).toBeGreaterThanOrEqual(15);
  });
});

describe("published render spec — what it says about itself", () => {
  it("names every element the render clears", () => {
    // The clear set is what makes a rule's `off` meaningful: a consumer that
    // starts from the geometry's own display state rather than a context has to
    // know which elements the engine considers switchable at all.
    expect(spec.clearLayers).toContain("tooth-base");
    expect(spec.clearLayers).toContain("filling-amalgam-occlusal");
    expect(spec.clearLayers).toEqual([...spec.clearLayers].sort());
    expect(new Set(spec.clearLayers).size).toBe(spec.clearLayers.length);
  });

  it("states the parts of the rule that cannot be read off the data", () => {
    // Application ORDER and the no-op-on-absence convention are both invisible
    // in the numbers and both wrong by default if guessed.
    expect(spec.switch.order).toContain("PUBLISHED ORDER");
    expect(spec.switch.absent).toContain("no-op");
    expect(spec.switch.rule).toContain("ancestor");
  });

  it("publishes the discoloration tint as a repaint, not a layer", () => {
    // It is the one finding with no layer at all: nothing in any rule's `on`
    // would ever show it, so a consumer reading only the rules would draw an
    // untinted crown and never know a value was charted.
    expect(Object.keys(spec.tints.byValue).length).toBeGreaterThan(0);
    expect(spec.tints.target).toContain("tooth-base");
    const tinted = new Set(Object.keys(spec.tints.byValue));
    for (const rule of spec.views.front.rules) {
      if ("discoloration" in rule.axes && tinted.has(rule.axes.discoloration as string)) {
        expect(rule.on).toEqual([]);
        expect(rule.off).toEqual([]);
      }
    }
  });
});
