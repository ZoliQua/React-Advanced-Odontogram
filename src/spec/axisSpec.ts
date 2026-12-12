// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

/**
 * The PUBLISHED clinical-axis specification — `src/registry/axes.ts` rendered
 * as language-neutral JSON, so a consumer outside TypeScript (the `odontogram`
 * R package, an analysis script, another EHR) can read the engine's clinical
 * vocabulary without parsing TypeScript or guessing.
 *
 * This is the first half of the payload contract the engine has so far only
 * held implicitly. Until now the only machine-readable description of a chart
 * was the FHIR terminology package (`fhir/`), which describes the CODES but not
 * the axes that carry them: which field a code lives on, what kind of value it
 * takes, which value means "nothing charted", and which SVG layer it draws.
 *
 * PURE: no DOM, no `Date`, no randomness, no engine state. Given the same
 * registry it returns the same object, which is what lets a test assert the
 * published artifact is in step rather than merely plausible.
 *
 * WHAT IS DELIBERATELY NOT EXPORTED — the registry carries two kinds of
 * predicate (`ClinicalAxis.appliesWhen`, gating a boolean axis on render
 * context, and `uiOptions[].when`, filtering a curated option list). A function
 * cannot be serialized, and reimplementing it from a description would be
 * guesswork. So the spec records only THAT a gate exists (`gated`,
 * `conditional`) and leaves the rule in the engine. A consumer must therefore
 * treat a gated axis as conditional: its absence from a tooth record never by
 * itself means "the clinician charted nothing" — it can equally mean the axis
 * did not apply to that tooth. This matters for any analysis that counts
 * findings across a mouth.
 */

import { AXES } from "../registry/axes";
import type { AxisValue, ClinicalAxis, ConceptRef } from "../registry/types";
import { LOCAL_SYSTEM } from "../fhir/codesystems";
import { PAYLOAD_VERSION } from "../state/payload";

/**
 * Version of the SPEC FORMAT — the shape of this document, not of the clinical
 * content it carries. Bump it only on a breaking change to the shape (a removed
 * or renamed key); adding a key is additive and does not.
 *
 * Deliberately NOT the package version: embedding that would rewrite the
 * published artifact on every release, the same churn the `fhir/` artifacts
 * already suffer (36 files, 71 lines, version string only, at 2.9.1). This
 * document changes when the AXES change.
 */
export const AXIS_SPEC_VERSION = "1.0.0";

/** One allowed value of an axis, as published. */
export interface SpecAxisValue {
  id: string;
  coding: ConceptRef;
  labelKey?: string;
  svgLayer?: string | string[];
}

/** One curated UI option, as published. `conditional` replaces the `when` predicate. */
export interface SpecUiOption {
  value: string;
  labelKey: string;
  /** Present and `true` when the engine filters this option by tooth context. */
  conditional?: true;
}

/** One chartable axis, as published. */
export interface SpecAxis {
  id: string;
  field: string;
  kind: ClinicalAxis["kind"];
  finding: ConceptRef;
  valueGroup?: string;
  skipValue?: string;
  surfacesField?: string;
  flag?: string;
  svgLayer?: string;
  /** Present and `true` when the engine gates this axis on render context. */
  gated?: true;
  values?: SpecAxisValue[];
  uiOptions?: SpecUiOption[];
}

/** The published document. */
export interface AxisSpec {
  specVersion: string;
  payloadVersion: string;
  localSystem: string;
  notice: string;
  gatingNote: string;
  axes: SpecAxis[];
}

/** Drop `undefined` keys so the emitted JSON has no holes and compares cleanly. */
function compact<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function specValue(v: AxisValue): SpecAxisValue {
  return compact({ id: v.id, coding: v.coding, labelKey: v.labelKey, svgLayer: v.svgLayer });
}

function specAxis(a: ClinicalAxis): SpecAxis {
  return compact({
    id: a.id,
    field: a.field,
    kind: a.kind,
    finding: a.finding,
    valueGroup: a.valueGroup,
    skipValue: a.skipValue,
    surfacesField: a.surfacesField,
    flag: a.flag,
    svgLayer: a.svgLayer,
    gated: a.appliesWhen ? (true as const) : undefined,
    values: a.values?.map(specValue),
    uiOptions: a.uiOptions?.map((o) =>
      compact({ value: o.value, labelKey: o.labelKey, conditional: o.when ? (true as const) : undefined }),
    ),
  });
}

/**
 * Build the published axis spec.
 *
 * Axis order is the REGISTRY's order, not alphabetical: that order is the
 * engine's own authoring/serialization order, and preserving it keeps the
 * artifact a faithful rendering of the registry rather than a reshuffled view
 * of it. It is deterministic either way, since `AXES` is a static array.
 */
export function buildAxisSpec(): AxisSpec {
  return {
    specVersion: AXIS_SPEC_VERSION,
    payloadVersion: PAYLOAD_VERSION,
    localSystem: LOCAL_SYSTEM,
    notice:
      "GENERATED from src/registry/axes.ts by `npm run spec:axes` — do not edit by hand; " +
      "src/__tests__/spec-axes.test.ts fails if this file drifts from the registry.",
    gatingNote:
      "`gated` and `conditional` mark axes and options the engine filters by tooth/render context. " +
      "The predicate itself is engine-only and is NOT published, so a gated axis missing from a tooth " +
      "record may mean either 'not charted' or 'did not apply to this tooth' — never assume the former.",
    axes: AXES.map(specAxis),
  };
}
