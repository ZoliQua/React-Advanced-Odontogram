// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

/**
 * The PUBLISHED JSON Schema for the chart payload — the document
 * `exportStatus()` writes and `importStatus()` reads, described in a form any
 * language can validate against.
 *
 * This is the second half of the payload contract. `spec/axes.json` publishes
 * the clinical VOCABULARY (which axes exist, what each value means, which code
 * carries it); this publishes the DOCUMENT that vocabulary is written into —
 * the nesting, which keys are optional, the numeric ranges, and the key sets of
 * the per-surface and per-site maps.
 *
 * A PRODUCER contract, not a reader's. It describes what the engine WRITES, so
 * `additionalProperties` is `false` almost everywhere and the three top-level
 * keys an export always carries are `required`. The engine's own importer is
 * deliberately far more tolerant — `hydrateState` accepts missing keys, retired
 * field names from payload 1.3/1.4, and out-of-range numbers, coercing or
 * dropping each. So:
 *
 *   - A document the engine exported validates.
 *   - A document that validates is one the engine can import.
 *   - A document the engine can import does NOT necessarily validate. A legacy
 *     payload carries fields this schema does not list (`crownMaterial`,
 *     `bridgeUnit`, `pulpInflam`, `rootResorption`, `cariesDepths`,
 *     `secondaryCaries`, …) and is rejected BY DESIGN: they are migration
 *     inputs, not part of the current document.
 *
 * PURE: no DOM, no `Date`, no randomness, no engine state. Every vocabulary and
 * every bound is read from the module that enforces it at runtime — the axis
 * registry, the `VALID_*` sets, `PERIO_RANGES`, `CASE_META_RANGES` — so the
 * published schema cannot describe a rule the engine does not apply. Nothing
 * here is retyped by hand.
 */

import { AXES } from "../registry/axes";
import {
  PAYLOAD_VERSION, PERIO_SITES, PERIO_RANGES,
  VALID_FILLING_SURFACES, VALID_FILLING_MATERIAL, VALID_CARIES_SEVERITY, VALID_ICDAS,
  VALID_RADIOGRAPHIC_DEPTH, VALID_FILLING_DEFECT_SET,
  VALID_FURCATION_ENTRANCE, VALID_FURCATION_GRADE, VALID_PLAQUE_SURFACE,
  VALID_DX_OVERRIDE_VALUE, TOOTH_LEVEL_DX_KEYS,
} from "../state/payload";
import { CASE_META_RANGES } from "../state/caseMeta";
import { VALID_CASE_KEY, VALID_LATERALITY } from "../dx/caseCodes";

/** A JSON Schema fragment. Deliberately loose: this module BUILDS schemas, it
 *  does not consume them, and a precise recursive type here would buy nothing
 *  that `ajv`'s own strict-mode compile in `spec-payload-schema.test.ts` does
 *  not already prove about the result. */
export type JsonSchema = Record<string, unknown>;

export const SCHEMA_ID =
  "https://github.com/ZoliQua/React-Advanced-Odontogram/spec/payload.schema.json";

/**
 * Permanent-dentition FDI tooth numbers — quadrant 1-4, position 1-8 — the only
 * keys `teeth`/`plan` ever carry. Written as the notation rule rather than as a
 * 32-entry list; `spec-payload-schema.test.ts` proves the pattern accepts every
 * member of `ALL_TEETH` and nothing else, which is why the rule can be stated
 * once here instead of importing the tooth list (and with it every inlined
 * tooth SVG) into this module.
 */
export const FDI_TOOTH_KEY_PATTERN = "^[1-4][1-8]$";

/** Set -> array in insertion order. The registry and the `VALID_*` sets are
 *  built in a fixed order, so the emitted schema is byte-stable. */
const list = <T>(s: Iterable<T>): T[] => Array.from(s);

/**
 * The schema for one registry axis's own field, derived from its `kind`.
 *
 * THROWS on an unknown field. The ordered field table below names every key
 * `serializeState` emits, and a typo there must fail loudly at build time — an
 * axis silently described as "anything" would be worse than no schema at all.
 */
function axisSchema(field: string): JsonSchema {
  const ax = AXES.find(a => a.field === field);
  if (!ax) throw new Error(`payloadSchema: no registry axis has field "${field}"`);
  const values = (ax.values ?? []).map(v => v.id);
  // The axis's own finding display, plus its "nothing charted" value where it
  // has one — both read from the registry, so the prose cannot contradict the
  // vocabulary beside it. `spec/axes.json` carries the codings themselves.
  const description = `${ax.finding.display}. Axis "${ax.id}" in spec/axes.json`
    + (ax.skipValue ? `; "${ax.skipValue}" means nothing charted on this axis.` : ".");
  switch (ax.kind) {
    case "boolean":
      return { type: "boolean", description };
    case "enum":
    case "restoration":
      if (values.length === 0) throw new Error(`payloadSchema: axis "${ax.id}" has no values`);
      return { type: "string", enum: values, description };
    case "set":
      if (values.length === 0) throw new Error(`payloadSchema: axis "${ax.id}" has no values`);
      return { type: "array", items: { type: "string", enum: values }, uniqueItems: true, description };
    default: {
      // Exhaustive today; a new `kind` must be given a shape deliberately
      // rather than defaulting to an unconstrained one.
      const kind: string = ax.kind;
      throw new Error(`payloadSchema: axis kind "${kind}" has no schema mapping`);
    }
  }
}

/** A closed `Record<key, value>` map: only the listed keys, each optional. */
function mapOf(keys: Iterable<string>, value: JsonSchema, description: string): JsonSchema {
  return {
    type: "object",
    description,
    properties: Object.fromEntries(list(keys).map(k => [k, value])),
    additionalProperties: false,
  };
}

/** An inclusive integer range, from the same `[min, max]` tuple the engine clamps with. */
function intRange([min, max]: readonly [number, number], description: string): JsonSchema {
  return { type: "integer", minimum: min, maximum: max, description };
}

const SURFACES = list(VALID_FILLING_SURFACES);
const FILLING_MATERIALS_STORED = list(VALID_FILLING_MATERIAL).filter(m => m !== "none");

/**
 * Every key a serialized tooth record can carry, IN THE ORDER
 * `serializeState` emits them.
 *
 * The order is not cosmetic: `spec-payload-schema.test.ts` asserts this list
 * equals `Object.keys()` of a real maximally-charted serialized tooth, so a
 * field added to `serializeState` and forgotten here fails the suite by name.
 * That assertion is the whole reason the table is written out rather than
 * generated from the registry alone — 44 of the 61 keys ARE registry axes, but
 * the other 17 (the per-surface maps, the perio sub-record, the graded indices,
 * the note and the plugin bag) have no axis, and a registry-only schema would
 * have silently omitted them.
 */
const TOOTH_FIELDS: [string, JsonSchema][] = [
  ["toothSelection", axisSchema("toothSelection")],
  ["pulpDx", axisSchema("pulpDx")],
  ["pulpLatin", axisSchema("pulpLatin")],
  ["apicalDx", axisSchema("apicalDx")],
  ["endoResection", axisSchema("endoResection")],
  ["resorptionType", axisSchema("resorptionType")],
  ["periImplant", axisSchema("periImplant")],
  ["mods", axisSchema("mods")],
  ["periapicalType", axisSchema("periapicalType")],
  ["endo", axisSchema("endo")],
  ["caries", axisSchema("caries")],
  ["cariesActiveDepth", {
    type: "integer", enum: list(VALID_ICDAS),
    description: "ICDAS code the caries picker applies to a newly marked surface. A UI default carried in the payload, not a finding.",
  }],
  ["cariesSeverity", mapOf(SURFACES, { type: "integer", enum: list(VALID_CARIES_SEVERITY) },
    "Unified per-surface caries severity 0-6. Read as ICDAS depth on an unfilled surface and as a CARS score on a filled one — the surface's filling state decides which, so the number alone is not interpretable.")],
  ["fillingMaterial", axisSchema("fillingMaterial")],
  ["fillingSurfaces", { type: "array", items: { type: "string", enum: SURFACES }, uniqueItems: true,
    description: "Filled surfaces. Always exactly the key set of `fillingSurfaceMaterials` — the engine re-derives it from that map on import." }],
  ["fillingSurfaceMaterials", mapOf(SURFACES, { type: "string", enum: FILLING_MATERIALS_STORED },
    "Material per filled surface. \"none\" is never stored: an unfilled surface has no key.")],
  ["fissureSealing", axisSchema("fissureSealing")],
  ["calculus", axisSchema("calculus")],
  ["contactMesial", axisSchema("contactMesial")],
  ["contactDistal", axisSchema("contactDistal")],
  ["wearEdge", axisSchema("wearEdge")],
  ["wearCervical", axisSchema("wearCervical")],
  ["discoloration", axisSchema("discoloration")],
  ["orthoAppliance", axisSchema("orthoAppliance")],
  ["orthoDrift", axisSchema("orthoDrift")],
  ["orthoVertical", axisSchema("orthoVertical")],
  ["orthoRotation", axisSchema("orthoRotation")],
  ["brokenMesial", axisSchema("brokenMesial")],
  ["brokenIncisal", axisSchema("brokenIncisal")],
  ["brokenDistal", axisSchema("brokenDistal")],
  ["extractionWound", axisSchema("extractionWound")],
  ["extractionPlan", axisSchema("extractionPlan")],
  ["parapulpalPin", axisSchema("parapulpalPin")],
  ["crownReplace", axisSchema("crownReplace")],
  ["crownNeeded", axisSchema("crownNeeded")],
  ["missingClosed", axisSchema("missingClosed")],
  ["bridgePillar", axisSchema("bridgePillar")],
  ["prosthesis", axisSchema("prosthesis")],
  ["mobility", axisSchema("mobility")],
  ["toothSubstrate", axisSchema("toothSubstrate")],
  ["restorationType", axisSchema("restorationType")],
  ["restorationMaterial", axisSchema("restorationMaterial")],
  ["crownLeakage", axisSchema("crownLeakage")],
  ["rootCaries", axisSchema("rootCaries")],
  ["radiographicDepth", mapOf(SURFACES, { type: "string", enum: list(VALID_RADIOGRAPHIC_DEPTH) },
    "Radiographic caries depth per surface, independent of the visual `cariesSeverity` scale.")],
  ["fillingDefect", mapOf(SURFACES, { type: "string", enum: list(VALID_FILLING_DEFECT_SET) },
    "Defect on an existing direct restoration. Only a surface present in `fillingSurfaceMaterials` can carry one.")],
  // ---- omitted entirely when nothing is charted (absence = not charted) ----
  ["perio", {
    type: "object",
    description: "Six-site periodontal probing record. Present only when at least one site is charted; a site absent from `pd` was NOT probed, which is not the same as a reading of 0.",
    properties: {
      pd: mapOf(PERIO_SITES, intRange(PERIO_RANGES.pd, "Probing depth, mm."),
        "Probing depth per site. A site is charted once it has a `pd`."),
      gm: mapOf(PERIO_SITES, intRange(PERIO_RANGES.gm, "Gingival margin relative to the CEJ, mm. SIGNED: recession positive, coronal/pseudopocket negative."),
        "Gingival margin per site. Defaults to 0 for a site that has a `pd` but no `gm`."),
      bop: { type: "array", items: { type: "string", enum: list(PERIO_SITES) }, uniqueItems: true,
        description: "Sites bleeding on probing. A site here that is not in `pd` is ignored — it cannot bleed if it was not probed." },
      sup: { type: "array", items: { type: "string", enum: list(PERIO_SITES) }, uniqueItems: true,
        description: "Sites with suppuration." },
    },
    // ONLY `pd`. `serializeState` writes all four together, but the FHIR
    // importer emits just the parts it has, and both are chart documents —
    // `parseFhirBundle(buildFhirBundle(...))` output is published as a
    // conformance golden, so a schema requiring four would contradict the
    // bundle's own fixtures. It would also contradict this record's own
    // descriptions: `gm` says it "defaults to 0 for a site that has a `pd` but
    // no `gm`", which can only happen if `gm` may be absent. A site is charted
    // once it has a `pd`; everything else about it is omit-when-empty, the same
    // convention as `furcation`, `plaque` and the graded indices.
    required: ["pd"],
    additionalProperties: false,
  }],
  ["furcation", mapOf(VALID_FURCATION_ENTRANCE, intRange([Math.min(...VALID_FURCATION_GRADE), Math.max(...VALID_FURCATION_GRADE)], "Glickman grade I-IV."),
    "Furcation grade per entrance. Which entrances a tooth actually has is position-dependent (`furcationEntrances()`) and is NOT expressed here — this is the union over all positions.")],
  ["plaque", { type: "array", items: { type: "string", enum: list(VALID_PLAQUE_SURFACE) }, uniqueItems: true,
    description: "O'Leary plaque surfaces." }],
  ["pi", mapOf(VALID_PLAQUE_SURFACE, intRange([1, 3], "Grade 1-3."),
    "Silness-Löe Plaque Index per surface. Grade 0 is never stored — it is indistinguishable from \"not charted\".")],
  ["gi", mapOf(VALID_PLAQUE_SURFACE, intRange([1, 3], "Grade 1-3."),
    "Löe-Silness Gingival Index per surface. Grade 0 is never stored.")],
  ["mpi", mapOf(VALID_PLAQUE_SURFACE, intRange([1, 3], "Grade 1-3."),
    "Mombelli modified Plaque Index per surface. Implant teeth only when authored interactively; import is not gated.")],
  ["mbi", mapOf(VALID_PLAQUE_SURFACE, intRange([1, 3], "Grade 1-3."),
    "Mombelli modified Sulcus Bleeding Index per surface. Implant teeth only when authored interactively; import is not gated.")],
  ["kg", intRange([0, 15], "Keratinized gingiva width in mm, buccal, per tooth (not per site). Absent = not charted; a stored 0 is a real measurement of 0.")],
  ["cejVisibility", axisSchema("cejVisibility")],
  ["rootConcavity", axisSchema("rootConcavity")],
  ["gingivalThickness", axisSchema("gingivalThickness")],
  ["millerClass", axisSchema("millerClass")],
  ["customStates", {
    type: "object",
    description: "Per-tooth state owned by host plugins, keyed by plugin id. The ONLY open object in this schema: the engine neither defines nor validates the values, and drops any key whose plugin is not registered on import.",
  }],
  ["note", { type: "string", description: "Free-text clinical note. Omitted when empty." }],
  ["dxOverrides", mapOf(TOOTH_LEVEL_DX_KEYS, { type: "string", enum: list(VALID_DX_OVERRIDE_VALUE) },
    "Clinician overrides of the derived tooth-level diagnoses: \"add\" forces one on with no matching finding, \"suppress\" forces one off despite one.")],
];

/** The per-tooth record. Every key optional — see the `$comment`. */
function toothSchema(): JsonSchema {
  return {
    type: "object",
    title: "Tooth record",
    description: "One tooth's findings. The engine writes all 46 unconditional keys on export; the 15 omit-when-empty keys appear only when charted.",
    $comment:
      "No key is `required`. An export carries the unconditional keys, but a payload produced by `parseFhirBundle()` carries only what the bundle expressed, " +
      "and every reader must default an absent key the way `hydrateState` does. Absence NEVER means zero: for every graded, per-site or per-surface axis it means NOT CHARTED.",
    properties: Object.fromEntries(TOOTH_FIELDS),
    additionalProperties: false,
  };
}

/** The `case` block — one shared, chart-independent record per case. */
function caseSchema(): JsonSchema {
  return {
    type: "object",
    title: "Case metadata",
    description: "Case-level context: patient identity, periodontal risk factors, the 2017-classification overrides and the case-level regional conditions. NOT per-tooth and NOT dual-state — the status and plan charts carry the same block. Omitted entirely when every field is at its default.",
    properties: {
      age: intRange(CASE_META_RANGES.age, "Patient age in years."),
      smokingStatus: { type: "string", enum: ["never", "former", "current"],
        description: "Smoking status. \"unknown\" is the default and is never written." },
      cigarettesPerDay: intRange(CASE_META_RANGES.cigarettesPerDay, "Cigarettes per day — a 2017 grade modifier."),
      diabetesStatus: { type: "string", enum: ["none", "present"],
        description: "Diabetes status. \"unknown\" is the default and is never written." },
      hba1c: { type: "number", minimum: CASE_META_RANGES.hba1c[0], maximum: CASE_META_RANGES.hba1c[1], multipleOf: 0.1,
        description: "HbA1c in %, one decimal — a 2017 grade modifier." },
      toothLossPerio: intRange(CASE_META_RANGES.toothLossPerio, "Teeth lost to periodontitis — a 2017 stage determinant."),
      maxRblPercent: intRange(CASE_META_RANGES.maxRblPercent, "Maximum radiographic bone loss, % of root length."),
      diagnosisOverride: { type: "string", enum: ["health", "gingivitis", "periodontitis"],
        description: "Clinician override of the derived periodontal diagnosis. Absent = the derived value stands." },
      stageOverride: { type: "string", enum: ["I", "II", "III", "IV"],
        description: "Clinician override of the derived stage. The derived-only placeholders \"na\"/\"indeterminate\" are not authorable." },
      gradeOverride: { type: "string", enum: ["A", "B", "C"], description: "Clinician override of the derived grade." },
      extentOverride: { type: "string", enum: ["localized", "generalized", "molar-incisor"],
        description: "Clinician override of the derived extent." },
      patientName: { type: "string", minLength: 1, description: "Patient display name, for the PDF report header. Not emitted to FHIR." },
      patientDob: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "Date of birth, ISO YYYY-MM-DD. Not emitted to FHIR." },
      examDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "Examination date, ISO YYYY-MM-DD. Not emitted to FHIR." },
      caseConditions: mapOf(VALID_CASE_KEY, { type: "string", enum: list(VALID_LATERALITY) },
        "Case-level regional conditions, each with a laterality. A condition whose code is not lateralizable is always \"unspecified\"."),
    },
    additionalProperties: false,
  };
}

/**
 * Build the published payload schema.
 *
 * Property order follows the document: `version`, `globals`, `teeth`, then the
 * two optional blocks — the same order `collectExportPayload` writes, so the
 * schema reads alongside an actual export rather than against it.
 */
export function buildPayloadSchema(): JsonSchema {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: SCHEMA_ID,
    title: "React Advanced Odontogram — chart payload",
    description:
      "The JSON document `exportStatus()` writes and `importStatus()` reads. " +
      `Generated from payload version ${PAYLOAD_VERSION}. ` +
      "Companion to spec/axes.json, which publishes the clinical vocabulary this document carries.",
    $comment:
      "GENERATED from src/state/payload.ts and src/registry/axes.ts by `npm run spec:payload` — do not edit by hand; " +
      "src/__tests__/spec-payload-schema.test.ts fails if this file drifts from the engine. " +
      "A PRODUCER contract: it describes what the engine writes. The importer is more tolerant — it accepts missing keys, " +
      "retired payload-1.x field names and out-of-range numbers, coercing each — so a document the engine can import does not necessarily validate here. " +
      "A pre-2.0 payload is rejected on purpose: its migration-only fields are not part of the current document.",
    type: "object",
    properties: {
      version: {
        type: "string",
        pattern: "^\\d+\\.\\d+$",
        description:
          `Payload version. The engine currently writes "${PAYLOAD_VERSION}". ` +
          "Do NOT compare it for equality: every version from 1.4 up is importable, and the only comparison the engine itself makes is \"older than 2.3\" (see `isLegacyPayloadVersion`).",
      },
      globals: {
        type: "object",
        title: "Chart-wide flags",
        description: "Whole-chart display flags and the edentulous marker. Session/app-level, shared by both charts — not owned by either.",
        properties: {
          wisdomVisible: { type: "boolean", description: "Third molars shown." },
          showBase: { type: "boolean", description: "Bone/gum base layer shown." },
          occlusalVisible: { type: "boolean", description: "Occlusal-view tiles shown." },
          showHealthyPulp: { type: "boolean", description: "Healthy-pulp layer shown." },
          edentulous: { type: "boolean", description: "Whole arch charted as edentulous." },
        },
        additionalProperties: false,
      },
      teeth: {
        type: "object",
        title: "Status chart",
        description: "The recorded current state, keyed by FDI tooth number. The primary chart: an export is always status-primary, even while the plan chart is on screen.",
        propertyNames: { pattern: FDI_TOOTH_KEY_PATTERN },
        additionalProperties: { $ref: "#/$defs/tooth" },
      },
      case: { $ref: "#/$defs/case" },
      plan: {
        type: "object",
        title: "Treatment-plan chart",
        description: "The planned state, same shape as `teeth`. Written only when the plan chart has been initialized AND differs from status, so a status-only case is unaffected by its existence.",
        propertyNames: { pattern: FDI_TOOTH_KEY_PATTERN },
        additionalProperties: { $ref: "#/$defs/tooth" },
      },
    },
    required: ["version", "globals", "teeth"],
    additionalProperties: false,
    $defs: {
      tooth: toothSchema(),
      case: caseSchema(),
    },
  };
}
