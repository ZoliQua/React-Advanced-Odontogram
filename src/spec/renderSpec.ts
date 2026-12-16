// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

/**
 * The published RENDER contract (`spec/render.json`).
 *
 * `spec/geometry/` publishes forty tooth drawings and `spec/anatomy.json` says
 * which drawing goes where. Neither says WHICH PARTS OF A DRAWING A FINDING
 * SHOWS, and that is the last thing a consumer needs before it can draw a
 * chart rather than a row of blank teeth.
 *
 * `axes.json` publishes a `svgLayer` for 21 of the 39 activations, and only for
 * the ones whose activation is a clean id. The rest — every restoration, every
 * filling, the broken-crown variants, the radix and crown-prep substrates, the
 * pulp glyphs, the per-surface recurrent-caries and defect markers — are
 * decided by `applyStateToSvgSingle`, in code, with gates and compositions and
 * severity-scaled opacity. A second implementation reading only `axes.json`
 * draws roughly half a chart and has no way to know it.
 *
 * Retyping that function in another language is not an option: the layer names
 * follow conventions (`filling-{material}-{surface}`, `{material}-crown`,
 * `subcaries-{surface}`) that look obvious enough to reproduce and are not
 * stated anywhere a consumer can read, and a convention guessed wrong draws a
 * plausible chart that is quietly wrong.
 *
 * So this document is DERIVED BY RUNNING THE RENDER, the same way
 * `spec/perio-classification-vectors.json` is derived by running the
 * derivation. For each clinical state worth probing the engine renders a real
 * template and reports which elements end up visible; the difference against a
 * baseline is the rule. Nothing here is transcribed, so nothing here can
 * disagree with the renderer it came from.
 *
 * Two halves, for the same reason the perio vectors have two:
 *
 *   - `rules` are SINGLE-AXIS differences against a named context. They are
 *     what a consumer composes to draw an arbitrary chart.
 *   - `vectors` are COMPLETE states with their complete expected output. They
 *     are what tells a consumer its composition of those rules is right, which
 *     the rules alone cannot: a rule says what one finding does on its own, and
 *     a chart is findings together.
 *
 * What it deliberately does NOT publish: the per-tooth context gates
 * (`ClinicalAxis.appliesWhen`), which are functions. `axes.json` already
 * records that a gate exists. A consumer applying these rules to a finding the
 * engine would have gated away draws it anyway — which is the right failure,
 * because the finding is in the document and silently dropping it would be a
 * chart that disagrees with its own data.
 */

import { AXES } from "../registry/axes";
import { allClearLayers } from "../registry/svgLayers";
import { RESTORATION_MATRIX } from "../registry/restorations";
import { VALID_FILLING_SURFACES, VALID_ICDAS, VALID_FILLING_DEFECT } from "../state/payload";
import { DISCOLORATION_TINT } from "../state/pulpApical";

/** Versions the document SHAPE, not the engine. Bump only on a breaking change. */
export const RENDER_SPEC_VERSION = "1.0.0";

/** One visible element: its id, and the inline style the render wrote on it. */
export type RenderLayer = { id: string; opacity?: string; class?: string };

/** A chart state as the payload carries it, restricted to what a probe sets. */
export type ProbeState = Record<string, unknown>;

/**
 * A baseline the rules are stated against.
 *
 * Which one applies is decided by `toothSelection` alone, and the values that
 * select it are listed rather than described, so a consumer does not have to
 * reproduce the engine's `isImplant`/`isMilktooth`/`isNone` predicates.
 */
export type RenderContext = {
  id: string;
  /** The state it was probed with — the context IS this state, rendered. */
  state: ProbeState;
  /** The `toothSelection` values that select this context. */
  toothSelection: string[];
  /** Every element visible with nothing else charted. */
  layers: RenderLayer[];
};

/** What one finding does, relative to one context. */
export type RenderRule = {
  /** Stable id: the fields it sets, as `field=value`, joined by `+`. */
  id: string;
  /** `"any"` when every context gave the same answer, else a context id. */
  context: string;
  /**
   * The payload fields a chart must carry for this rule to apply.
   *
   * An array matches by containment and an object by its entries, so a rule
   * keyed on one carious surface applies to a chart carrying three.
   */
  axes: ProbeState;
  /**
   * The complete state that was rendered to get `on`/`off`.
   *
   * Usually `seed` plus `axes`, but not always: a per-surface marker needs a
   * concrete filling MATERIAL to render and is published without one, because
   * the marker is the same artwork for every material. Publishing what was
   * actually rendered is what makes the difference auditable.
   */
  probed: ProbeState;
  /**
   * The companion state the effect was observed on top of; `{}` when none.
   *
   * Two reasons a probe needs one. A finding may draw nothing on its own
   * because the engine gates it on another field — a marginal-leakage marker
   * needs a crown to be leaking from, a lesion subtype needs an apical
   * diagnosis to qualify — and probing it bare reports "draws nothing", which
   * is true of the probe and false of the finding. And a finding may REPLACE
   * another rather than add to it: a filling on a carious surface turns primary
   * caries into recurrent caries, and an endodontic filling suppresses the pulp
   * glyph a diagnosis switched on. Seeding the probe with what it modifies is
   * what makes the `off` list say so.
   */
  seed: ProbeState;
  /** Elements to show, carrying any inline style the render writes on them. */
  on: RenderLayer[];
  /** Element ids to hide. */
  off: string[];
};

/** A complete state with its complete expected output. */
export type RenderVector = { name: string; state: ProbeState; layers: RenderLayer[] };

export type RenderView = {
  /** The template the probes were rendered on, as `geometry/index.json` names it. */
  probeTemplate: string;
  /** The FDI tooth it was rendered as. */
  probeTooth: number;
  contexts: RenderContext[];
  rules: RenderRule[];
  vectors: RenderVector[];
};

export type RenderSpec = {
  specVersion: string;
  notice: string;
  switch: {
    element: string;
    rule: string;
    order: string;
    seed: string;
    absent: string;
  };
  /** Every element the render turns off before applying state. */
  clearLayers: string[];
  /** The companion states every probe is retried on, in order, when it draws nothing bare. */
  seeds: { state: ProbeState; why: string }[];
  /** Caries severity → the style the render writes, by surface state. */
  severity: {
    rule: string;
    probeSurface: string;
    primary: Record<string, RenderLayer>;
    recurrent: Record<string, RenderLayer>;
  };
  /** Discoloration repaints a fill instead of switching a layer. */
  tints: { target: string; byValue: Record<string, string> };
  views: { front: RenderView; occlusal: RenderView };
};

/** The renderer, injected so this module stays free of the DOM. */
export type RenderProbe = (view: ToothViewId, state: ProbeState) => RenderLayer[];

export type ToothViewId = "front" | "occlusal";

/**
 * A probe: the payload fields it sets, and optionally the state it sets them
 * on top of. A probe declares its own `seed` when the finding MODIFIES another
 * one; otherwise the generator searches `SEEDS` for one that makes it visible.
 */
type Probe = {
  id: string;
  /** What a chart must carry for the rule to apply. */
  axes: ProbeState;
  /** What to render, when that is more than `axes`. Defaults to `axes`. */
  render?: ProbeState;
  /** The state to render it on top of. Defaults to the `SEEDS` search. */
  seed?: ProbeState;
};

const SURFACES = [...VALID_FILLING_SURFACES] as string[];
const SEVERITIES = [...VALID_ICDAS] as number[];
const DEFECTS = ([...VALID_FILLING_DEFECT] as string[]).filter((d) => d !== "none");

/**
 * Axis pairs where one finding REPLACES another rather than adding to it.
 *
 * An endodontic filling suppresses the pulp glyph a diagnosis switched on; a
 * fixed restoration on an implant suppresses the attachment the prosthesis
 * drew. Neither shows up in a single-axis probe — each finding on its own is
 * exactly what its rule says — so the pair is rendered and compared against
 * what the two rules COMPOSE to, and the difference is published as a rule of
 * its own, applied after both.
 *
 * The pairs are declared rather than discovered: probing all 44x44 of them
 * would be two thousand renders for a handful of answers. What says the list is
 * complete is `vectors` — a chart whose findings interact in a way no rule
 * covers cannot be rebuilt from the rules, and that is a failing test rather
 * than a quietly wrong picture.
 */
const INTERACTIONS: { axes: [string, string]; render?: ProbeState }[] = [
  { axes: ["pulpDx", "endo"] },
  { axes: ["pulpDx", "pulpLatin"] },
  // A restoration needs a material to draw at all. The material is NOT part of
  // the matcher: what an interaction contributes is the suppression, and the
  // layers the restoration itself adds come from its own rule whatever it is
  // made of. The test asserts that independence rather than assuming it.
  { axes: ["prosthesis", "restorationType"], render: { restorationMaterial: "zircon" } },
  { axes: ["toothSubstrate", "restorationType"], render: { restorationMaterial: "zircon", brokenMesial: true } },
];

/** The surface the severity ramp is probed on; the test asserts the rest agree. */
const SEVERITY_PROBE_SURFACE = "occlusal";

/**
 * Companion states, tried in order until a probe reports a visible effect.
 *
 * Deliberately short and deliberately clinical: each one is the finding's own
 * precondition, not a search over the state space. `bare` first, so a finding
 * that needs no companion is never published as if it did.
 */
const SEEDS: { state: ProbeState; why: string }[] = [
  { state: {}, why: "the finding draws on its own" },
  {
    state: { restorationType: "crown", restorationMaterial: "zircon" },
    why: "a marker on a restoration needs the restoration to be there",
  },
  {
    state: { apicalDx: "asymptomatic-apical-periodontitis" },
    why: "a lesion subtype qualifies a diagnosis and draws nothing without one",
  },
];

const CONTEXTS: { id: string; state: ProbeState; toothSelection: string[] }[] = [
  // `tooth-under-gum` and `no-tooth-after-extraction` are present-tooth states
  // with their own layer; they are rules in this context rather than contexts
  // of their own.
  { id: "present", state: {}, toothSelection: ["tooth-base", "tooth-under-gum", "no-tooth-after-extraction"] },
  { id: "implant", state: { toothSelection: "implant" }, toothSelection: ["implant"] },
  { id: "milktooth", state: { toothSelection: "milktooth" }, toothSelection: ["milktooth"] },
  { id: "gap", state: { toothSelection: "none" }, toothSelection: ["none"] },
];

/** The axis ids whose activation is composed from more than one field. */
const COMPOSED_AXES = new Set([
  "toothSelection", "toothSubstrate", "restorationType", "restorationMaterial",
  "caries", "fillingMaterial",
]);

/** An axis's charted values — everything but the one that means "not charted". */
function axisValues(axis: string): string[] {
  const found = AXES.find((a) => a.id === axis);
  return (found?.values ?? []).map((v) => v.id).filter((id) => id !== found?.skipValue);
}

function probeId(axes: ProbeState): string {
  return Object.entries(axes)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(",") : typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)}`)
    .join("+");
}

/**
 * Every probe, derived from the registries.
 *
 * One per axis value for the axes whose field answers on its own, and one per
 * valid combination for the six that do not. The combinations are read from
 * `RESTORATION_MATRIX` and the payload's own surface/severity/defect sets, so
 * adding a material or a surface adds its probes here with no edit.
 */
export function renderProbes(): Probe[] {
  const out: Probe[] = [];
  const push = (axes: ProbeState, seed?: ProbeState, render?: ProbeState) =>
    out.push({ id: probeId(render ?? axes), axes, ...(seed ? { seed } : {}), ...(render ? { render } : {}) });

  for (const ax of AXES) {
    if (COMPOSED_AXES.has(ax.id)) continue;
    if (ax.kind === "boolean") { push({ [ax.field]: true }); continue; }
    for (const v of ax.values ?? []) {
      if (v.id === ax.skipValue) continue;
      push({ [ax.field]: ax.kind === "set" ? [v.id] : v.id });
    }
  }

  // toothSelection: the two values that are not contexts of their own.
  for (const v of ["tooth-under-gum", "no-tooth-after-extraction"]) push({ toothSelection: v });

  // toothSubstrate: `broken` needs to be told WHICH corner, and the engine
  // picks one of seven variant drawings from the three flags.
  for (const v of (AXES.find((a) => a.id === "toothSubstrate")?.values ?? [])) {
    if (v.id === "natural") continue;
    if (v.id !== "broken") { push({ toothSubstrate: v.id }); continue; }
    const flags = ["brokenMesial", "brokenIncisal", "brokenDistal"];
    for (let mask = 1; mask < 8; mask++) {
      const axes: ProbeState = { toothSubstrate: "broken" };
      flags.forEach((f, i) => { if (mask & (1 << i)) axes[f] = true; });
      push(axes);
    }
  }

  // restorationType x restorationMaterial. Every pair the matrix declares is
  // probed in both views: an onlay is authored occlusally but a tooth bearing
  // one still has to draw laterally, and what the render does there is exactly
  // the kind of fallback a consumer cannot guess.
  for (const [type, spec] of Object.entries(RESTORATION_MATRIX)) {
    for (const material of spec.materials) {
      push({ restorationType: type, restorationMaterial: material });
    }
  }

  // caries, per surface, with no severity charted (the ramp is published
  // separately — see `severity`).
  for (const v of (AXES.find((a) => a.id === "caries")?.values ?? [])) {
    push({ caries: [v.id] });
  }

  // Fillings, per material per surface, and the recurrent-caries state that is
  // a caries surface WITH a filling on it rather than a field of its own.
  const materials = (AXES.find((a) => a.id === "fillingMaterial")?.values ?? [])
    .map((v) => v.id).filter((id) => id !== "none");
  for (const material of materials) {
    for (const surface of SURFACES) {
      push({ fillingSurfaces: [surface], fillingSurfaceMaterials: { [surface]: material } });
    }
  }
  for (const surface of SURFACES) {
    const filled = {
      fillingSurfaces: [surface],
      fillingSurfaceMaterials: { [surface]: materials[0] },
    };
    // A filling on a carious surface REPLACES the primary-caries element with
    // the recurrent-caries one, so the probe is seeded with the caries it
    // modifies — otherwise its `off` would be empty and a consumer would draw
    // both.
    //
    // Neither of these two keys on the MATERIAL, though the probe needs a
    // concrete one to render: the recurrent-caries and defect markers are the
    // same artwork whatever the filling is made of, which the test asserts
    // rather than assumes. Keying on it would silence the rule for every other
    // material.
    push(
      { caries: [`caries-${surface}`], fillingSurfaces: [surface] },
      { caries: [`caries-${surface}`] },
      { caries: [`caries-${surface}`], ...filled },
    );
    for (const defect of DEFECTS) {
      push(
        { fillingSurfaces: [surface], fillingDefect: { [surface]: defect } },
        filled,
        { ...filled, fillingDefect: { [surface]: defect } },
      );
    }
  }

  return out;
}

/**
 * Complete states, for checking that a consumer composes the rules correctly.
 *
 * Each one puts findings TOGETHER in a way a single-axis rule cannot describe:
 * a crown that hides the gloss a broken corner would also have hidden, an endo
 * filling that suppresses the pulp glyph a diagnosis switched on, a filled
 * surface that turns primary caries into recurrent caries.
 */
export function renderVectors(): { name: string; state: ProbeState }[] {
  return [
    { name: "sound-tooth", state: {} },
    { name: "crown-on-natural-tooth", state: { restorationType: "crown", restorationMaterial: "zircon" } },
    { name: "crown-replace-planned", state: { restorationType: "crown", restorationMaterial: "metal-ceramic", crownReplace: true, crownLeakage: true } },
    { name: "bridge-pontic-in-gap", state: { toothSelection: "none", restorationType: "bridge", restorationMaterial: "emax" } },
    { name: "broken-corner-with-caries", state: { toothSubstrate: "broken", brokenMesial: true, caries: ["caries-mesial"], cariesSeverity: { mesial: 4 } } },
    { name: "crown-on-prepared-tooth", state: { toothSubstrate: "crownprep", restorationType: "crown", restorationMaterial: "gold" } },
    { name: "radix-with-apical-lesion", state: { toothSubstrate: "radix", apicalDx: "asymptomatic-apical-periodontitis", periapicalType: "granuloma" } },
    { name: "root-treated-necrotic-pulp", state: { endo: "endo-filling", pulpDx: "necrosis" } },
    { name: "diseased-pulp-untreated", state: { pulpDx: "irreversible-pulpitis" } },
    { name: "reversible-pulpitis", state: { pulpDx: "reversible-pulpitis" } },
    { name: "two-fillings-one-recurrent", state: {
      fillingSurfaces: ["occlusal", "mesial"],
      fillingSurfaceMaterials: { occlusal: "amalgam", mesial: "composite" },
      caries: ["caries-occlusal"], cariesSeverity: { occlusal: 5 },
    } },
    { name: "filling-with-marginal-defect", state: {
      fillingSurfaces: ["distal"], fillingSurfaceMaterials: { distal: "gic" },
      fillingDefect: { distal: "marginal" },
    } },
    { name: "implant-with-peri-implantitis", state: { toothSelection: "implant", periImplant: "peri-implantitis-severe" } },
    { name: "implant-with-crown-and-locator", state: { toothSelection: "implant", restorationType: "crown", restorationMaterial: "zircon", prosthesis: "locator" } },
    { name: "milk-tooth-with-caries", state: { toothSelection: "milktooth", caries: ["caries-occlusal"], cariesSeverity: { occlusal: 2 } } },
    { name: "milk-tooth-diseased-pulp", state: { toothSelection: "milktooth", pulpDx: "necrosis" } },
    { name: "extraction-socket", state: { toothSelection: "none", extractionWound: true, mods: ["inflammation"] } },
    { name: "missing-and-closed", state: { toothSelection: "none", missingClosed: true } },
    { name: "tooth-under-gum", state: { toothSelection: "tooth-under-gum" } },
    { name: "periodontally-involved", state: { mods: ["parodontal", "mobility"], calculus: true, rootCaries: "arrested" } },
    { name: "worn-and-discoloured", state: { wearEdge: "attrition", wearCervical: "abfraction", discoloration: "tetracycline" } },
    { name: "orthodontic-tooth", state: { orthoAppliance: "bracket", orthoDrift: "mesial", orthoVertical: "extrusion", orthoRotation: true } },
    { name: "extraction-planned", state: { extractionPlan: true, mods: ["mobility"], mobility: "m3" } },
    { name: "contacts-lost-both-sides", state: { contactMesial: true, contactDistal: true, fissureSealing: true } },
    { name: "crown-prepared-with-pin", state: { toothSubstrate: "crownprep", parapulpalPin: true } },
    { name: "internal-resorption", state: { resorptionType: "internal", endo: "endo-medical-filling" } },
  ];
}

const layerKey = (l: RenderLayer) => `${l.id}\u0000${l.opacity ?? ""}\u0000${l.class ?? ""}`;

/** `on` is every element the probe shows OR restyles; `off` every id it hides. */
function diff(base: RenderLayer[], probe: RenderLayer[]): { on: RenderLayer[]; off: string[] } {
  const baseByKey = new Set(base.map(layerKey));
  const probeIds = new Set(probe.map((l) => l.id));
  return {
    on: probe.filter((l) => !baseByKey.has(layerKey(l))),
    off: base.filter((l) => !probeIds.has(l.id)).map((l) => l.id),
  };
}

const isNoOp = (r: RenderRule) => r.on.length === 0 && r.off.length === 0;

/**
 * One rule when every context agreed, otherwise one per context that does
 * something.
 *
 * The collapse is DERIVED from the renders rather than assumed from the axis.
 * The drop is not a size optimisation: a rule with nothing to show and nothing
 * to hide is a no-op for the resolver, so publishing one per context would say
 * only that the engine was asked. A finding that draws nothing ANYWHERE is kept
 * — that is a fact about the finding, and the only place a consumer can learn
 * it.
 */
function collapse(perContext: RenderRule[]): RenderRule[] {
  if (perContext.every((r) => sameEffect(r, perContext[0]))) {
    return [{ ...perContext[0], context: "any" }];
  }
  return perContext.filter((r) => !isNoOp(r));
}

const sameEffect = (a: RenderRule, b: RenderRule) =>
  JSON.stringify([a.seed, a.probed, a.on, a.off]) === JSON.stringify([b.seed, b.probed, b.on, b.off]);

/** Does a chart carry what a rule asks for? Arrays by containment, objects by entry. */
function ruleApplies(axes: ProbeState, state: ProbeState): boolean {
  return Object.entries(axes).every(([field, want]) => {
    const got = state[field];
    if (Array.isArray(want)) {
      return Array.isArray(got) && want.every((w) => (got as unknown[]).includes(w));
    }
    if (want !== null && typeof want === "object") {
      if (got === null || typeof got !== "object") return false;
      return Object.entries(want as Record<string, unknown>)
        .every(([k, v]) => (got as Record<string, unknown>)[k] === v);
    }
    return got === want;
  });
}

/**
 * The reference composition: a chart state and the published document in, the
 * set of visible elements out.
 *
 * This is what `switch.order` describes, written once so the generator and the
 * conformance tests cannot drift from each other — and so the interaction pass
 * below can ask what the rules it has already published COMPOSE to.
 */
export function resolveVisible(
  view: Pick<RenderView, "contexts" | "rules">,
  state: ProbeState,
  severity?: RenderSpec["severity"],
): Map<string, RenderLayer> {
  const selection = (state.toothSelection as string | undefined) ?? "tooth-base";
  const context = view.contexts.find((c) => c.toothSelection.includes(selection));
  if (!context) throw new Error(`render spec: no context for toothSelection ${selection}`);

  const visible = new Map(context.layers.map((l) => [l.id, l]));
  for (const rule of view.rules) {
    if (rule.context !== "any" && rule.context !== context.id) continue;
    if (!ruleApplies(rule.axes, state)) continue;
    for (const id of rule.off) visible.delete(id);
    for (const layer of rule.on) visible.set(layer.id, layer);
  }
  if (!severity) return visible;

  const charted = new Set((state.caries as string[] | undefined) ?? []);
  const filled = (state.fillingSurfaceMaterials as Record<string, string> | undefined) ?? {};
  for (const [surface, grade] of Object.entries(
    (state.cariesSeverity as Record<string, number> | undefined) ?? {},
  )) {
    if (!charted.has(`caries-${surface}`)) continue;
    const recurrent = surface in filled;
    const style = (recurrent ? severity.recurrent : severity.primary)[String(grade)];
    const id = recurrent ? `subcaries-${surface}` : `caries-${surface}`;
    if (!style || !visible.has(id)) continue;
    visible.set(id, { ...style, id });
  }
  return visible;
}

function buildView(view: ToothViewId, probeTemplate: string, probeTooth: number, probe: RenderProbe): RenderView {
  const contexts: RenderContext[] = CONTEXTS.map((c) => ({
    id: c.id,
    state: c.state,
    toothSelection: c.toothSelection,
    layers: probe(view, c.state),
  }));
  const byId = new Map(contexts.map((c) => [c.id, c]));

  const rules: RenderRule[] = [];
  for (const p of renderProbes()) {
    const perContext = contexts.map((c) => {
      const candidates = p.seed ? [{ state: p.seed, why: "" }] : SEEDS;
      const applied = p.render ?? p.axes;
      let chosen: RenderRule | null = null;
      for (const seed of candidates) {
        const base = Object.keys(seed.state).length === 0
          ? byId.get(c.id)!.layers
          : probe(view, { ...c.state, ...seed.state });
        const probed = { ...seed.state, ...applied };
        const d = diff(base, probe(view, { ...c.state, ...probed }));
        const rule: RenderRule = {
          id: p.id, context: c.id, axes: p.axes, probed, seed: seed.state, on: d.on, off: d.off,
        };
        if (chosen === null) chosen = rule;
        if (d.on.length > 0 || d.off.length > 0) { chosen = rule; break; }
      }
      return chosen as RenderRule;
    });
    rules.push(...collapse(perContext));
  }

  // What the single-axis rules MISS: render each declared pair and compare it
  // against what those rules compose to. `on` is what only the combination
  // shows, `off` what either rule showed and the combination does not.
  for (const pair of INTERACTIONS) {
    const [first, second] = pair.axes;
    for (const a of axisValues(first)) {
      for (const b of axisValues(second)) {
        const axes = { [first]: a, [second]: b };
        const state = { ...axes, ...(pair.render ?? {}) };
        const perContext = contexts.map((c) => {
          const actual = probe(view, { ...c.state, ...state });
          const naive = resolveVisible({ contexts, rules }, { ...c.state, ...state });
          const naiveKeys = new Set([...naive.values()].map(layerKey));
          const actualIds = new Set(actual.map((l) => l.id));
          return {
            id: probeId(state),
            context: c.id,
            axes,
            probed: state,
            seed: {} as ProbeState,
            on: actual.filter((l) => !naiveKeys.has(layerKey(l))),
            off: [...naive.keys()].filter((id) => !actualIds.has(id)),
          };
        });
        if (perContext.every(isNoOp)) continue;
        rules.push(...collapse(perContext));
      }
    }
  }

  const vectors: RenderVector[] = renderVectors().map((v) => ({
    name: v.name,
    state: v.state,
    layers: probe(view, v.state),
  }));

  return { probeTemplate, probeTooth, contexts, rules, vectors };
}

/** The caries severity ramp, read off one surface in the `present` context. */
function buildSeverity(probe: RenderProbe): RenderSpec["severity"] {
  const surface = SEVERITY_PROBE_SURFACE;
  const caries = `caries-${surface}`;
  const subcaries = `subcaries-${surface}`;
  const read = (state: ProbeState, id: string): RenderLayer => {
    const hit = probe("front", state).find((l) => l.id === id);
    if (!hit) throw new Error(`render spec: severity probe found no ${id}`);
    return hit;
  };
  const primary: Record<string, RenderLayer> = {};
  const recurrent: Record<string, RenderLayer> = {};
  for (const severity of SEVERITIES) {
    primary[String(severity)] = read({ caries: [caries], cariesSeverity: { [surface]: severity } }, caries);
    recurrent[String(severity)] = read({
      caries: [caries], cariesSeverity: { [surface]: severity },
      fillingSurfaces: [surface], fillingSurfaceMaterials: { [surface]: "amalgam" },
    }, subcaries);
  }
  return {
    rule:
      "A charted `cariesSeverity` for a surface RESTYLES that surface's caries " +
      "element after the rules have been applied: `recurrent[severity]` when " +
      "the surface also carries a filling (the element is subcaries-{surface}), " +
      "`primary[severity]` when it does not (caries-{surface}). A surface in " +
      "`caries` with no stored severity keeps the style its rule published.",
    probeSurface: surface,
    primary,
    recurrent,
  };
}

/**
 * Build the published render document.
 *
 * `probe` renders a state onto the view's template and returns the elements
 * that end up visible, in document order. The caller owns the DOM; this
 * function owns which states are worth asking about.
 */
export function buildRenderSpec(probe: RenderProbe): RenderSpec {
  return {
    specVersion: RENDER_SPEC_VERSION,
    notice:
      "GENERATED by rendering src/assets/teeth-svgs/measured/ with the engine's " +
      "own renderer. Do not hand-edit. Says which elements of a drawing in " +
      "spec/geometry/ a finding makes visible. `rules` are what a consumer " +
      "composes; `vectors` are what tells it the composition is right. The " +
      "per-tooth gates (ClinicalAxis.appliesWhen) are functions and are NOT " +
      "published — see axes.json's `gated` flag.",
    switch: {
      element:
        "An id names either a <g> layer or a single shape; spec/geometry/ " +
        "publishes both under the same namespace, and roughly half the ids " +
        "here are shapes.",
      rule:
        "An element is drawn when its own id and every ancestor layer's id are " +
        "in the visible set. A shape with no id inherits its layer's " +
        "visibility. `opacity` and `class` are inline styles the render writes " +
        "ON TOP of the style spec/geometry/ publishes for that element.",
      order:
        "Start from the context's `layers`, then apply every matching rule IN " +
        "PUBLISHED ORDER, removing its `off` and adding its `on`. The ORDER OF " +
        "THE RULES is load-bearing -- a later rule is what says a finding " +
        "replaces an earlier one -- while within a single rule `on` and `off` " +
        "are disjoint, so their relative order is not.",
      seed:
        "A rule's `seed` is the companion state its effect was observed on top " +
        "of, NOT a condition on applying it: apply the rule whenever its `axes` " +
        "match. The engine gates some findings per tooth and does not publish " +
        "the gate, so a consumer draws a finding the engine would have hidden. " +
        "That is the intended failure -- the finding is in the document.",
      absent:
        "A rule may name an element a given template does not have — the four " +
        "occlusal-only and main-view-only layers, and every layer a molar has " +
        "and an incisor does not. The engine treats that as a no-op and so " +
        "must a consumer; it is not a defect in either.",
    },
    clearLayers: [...allClearLayers()].sort(),
    seeds: SEEDS,
    severity: buildSeverity(probe),
    tints: {
      target:
        "the fill of the active crown shape (tooth-base, or milktooth-base on a " +
        "milk tooth) — a repaint, not a layer switch, so it does not appear in " +
        "any rule's `on`",
      byValue: { ...DISCOLORATION_TINT },
    },
    views: {
      // Probed on the upper first PREMOLAR, not a molar. A molar has no
      // deciduous predecessor, so its template carries no milk-tooth artwork at
      // all and the milk-tooth context would come out empty -- publishing, for
      // every milk tooth in every chart, a baseline that draws nothing.
      // Template 14 carries the milk-tooth layers, the fissure sealant and the
      // occlusal aspect's onlay and lingual artwork, and its switchable ids are
      // a superset of every other template's in its view. The test asserts that
      // superset rather than trusting it.
      front: buildView("front", "14", 14, probe),
      occlusal: buildView("occlusal", "14_occl", 14, probe),
    },
  };
}
