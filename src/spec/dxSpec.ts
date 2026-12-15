// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

/**
 * The PUBLISHED dental-diagnosis contract: the coded catalog, the one WHO
 * refinement the exporter applies, and one input/output vector per branch of
 * `deriveDentalDiagnoses`.
 *
 * WHY THIS EXISTS. `spec/axes.json` publishes the clinical vocabulary and
 * `spec/payload.schema.json` the document that carries it — but neither says
 * which `Condition` resources a chart produces. That is a DERIVATION: 27 coded
 * diagnoses, five enum→diagnosis tables, three presence rules, an override
 * channel, and a caries-depth refinement that reads two different per-surface
 * scales and has to know which one a surface is currently on. None of it is
 * lookup-able from the published data, and all of it is on the wire — a
 * conformant bundle carries the Conditions.
 *
 * The same argument as `spec/perio-classification-vectors.json`, one layer up:
 * that file publishes the whole-mouth 2017 classification, this one the
 * per-tooth diagnoses. The concrete case for publishing BEHAVIOUR rather than
 * trusting a prose description is on record there (PR #41's staging bug, which
 * an independent reimplementation would have reproduced with nothing to signal
 * it). The same trap is live here and sharper: `deriveCariesDetail` deliberately
 * refuses to read `cariesSeverity` as a depth on a FILLED surface, because on
 * such a surface the field holds a CARS activity score instead — and a legacy
 * payload's hydrate INFERS the score 3 there. An implementation that missed
 * that one predicate would publish "caries limited to enamel" (K02.0) from a
 * number that never said anything about depth, on teeth nobody ever assessed
 * radiographically. It is a single `if`, it is invisible from the outside, and
 * it is wrong in the direction of a confident false claim. Vector
 * `caries-detail-filled-surface-severity-ignored` pins it.
 *
 * WHAT IS HERE AND WHAT IS NOT. The catalog and the WHO refinement are DATA,
 * read from `src/dx/codes.ts` and `src/dx/refine.ts` — never restated. The
 * derivation RULES are deliberately not published as data: they have structure
 * (an ordering, an override that replaces a code rather than adding one, a
 * three-way OR, a presence gate that applies to some findings and not others)
 * and a table pretending otherwise would be a worse description than the
 * vectors. The national coding packs (`src/dx/packs.ts`) and the ICD-10-CM
 * refinement are NOT published: they are an export OPTION, off by default,
 * absent from every conformance fixture, and a second implementation is not
 * expected to carry them.
 *
 * EVERY INPUT IS A COMPLETE PAYLOAD. Feed `input` to your own derivation
 * verbatim and compare against `expected`; nothing has to be reconstructed from
 * a helper or a default. The mouths are one or two teeth, so each case pins one
 * rule and reads as the rule it pins.
 *
 * THE EXPECTED OUTPUTS ARE NOT HAND-WRITTEN. They come from running
 * `deriveDentalDiagnoses` at generation time, so the file records what the
 * engine does rather than a second opinion about what it ought to do. Its worth
 * as a test is in being FROZEN: `spec-dx.test.ts` fails the moment the live
 * derivation stops agreeing with the published file, so a change in diagnostic
 * behaviour cannot reach a release without someone regenerating this and
 * reading the diff.
 *
 * PURE: no DOM, no `Date`, no randomness, no engine state.
 */

import { DX_CODES, type DiagnosisKey } from "../dx/codes";
import { WHO_CARIES } from "../dx/refine";
import { deriveDentalDiagnoses, type DerivedDiagnosis } from "../dx/derive";
import { ICD10_SYSTEM, SNOMED_SYSTEM, FDI_SYSTEM, LOCAL_SYSTEM } from "../fhir/codesystems";
import { CASE_DX_CODES, VALID_LATERALITY, type Laterality } from "../dx/caseCodes";

/**
 * Version of the DOCUMENT SHAPE, not of the clinical content. A changed
 * expectation is a content change, visible in the diff; bump this only when the
 * shape breaks. Deliberately not the package version, for the same reason
 * `axes.json` carries none — it would rewrite the artifact every release.
 */
export const DX_SPEC_VERSION = "1.0.0";

/** A serialized tooth record, as the payload carries it. */
type ToothRecordJson = Record<string, unknown>;

/** One published case: a complete payload, the rule it pins, and what the engine derives. */
export interface DxVectorCase {
  /** Stable id. An implementation reports failures by it, so it never changes meaning. */
  id: string;
  /** The branch this case pins, and the rule behind it. */
  why: string;
  input: { teeth: Record<string, ToothRecordJson> };
  expected: DerivedDiagnosis[];
}

export interface DxSpec {
  specVersion: string;
  notice: string;
  systems: { icd10: string; snomed: string; fdi: string };
  /** The coded catalog, verbatim from `src/dx/codes.ts`. */
  codes: Record<string, { icd10?: string; icd10Display: string; snomed?: string }>;
  /**
   * The only refinement the WHO export applies: caries depth. Keyed by the
   * `detail.depth` a case's `expected` carries, so a consumer joins the two
   * without a convention.
   */
  whoRefinement: { caries: { depth: Record<string, { code: string; display: string }> } };
  /**
   * Catalog keys that `deriveDentalDiagnoses` never produces, with the reason.
   * Every key is either covered by a vector or listed here — `spec-dx.test.ts`
   * asserts exactly that, so adding a diagnosis forces the decision instead of
   * quietly shipping an uncovered code.
   */
  notDerivedPerTooth: Array<{ key: string; reason: string }>;
  /** The Condition resource the exporter builds from a derived diagnosis. */
  conditionShape: {
    idTemplate: string;
    note: string;
  };
  /**
   * The case-level (whole-mouth / regional) conditions — a separate catalog from
   * the per-tooth one, and a different kind of thing: these are AUTHORED on
   * `payload.case.caseConditions`, never derived from a tooth, so there is
   * nothing to publish vectors for. The published payload schema already carries
   * the keys and the laterality enum; what it cannot carry is which ICD-10 code
   * each key means and which keys take a laterality qualifier at all.
   */
  caseConditions: {
    laterality: readonly string[];
    lateralityCodeTemplate: string;
    lateralityDisplays: Record<string, string>;
    codes: Record<string, { icd10: string; icd10Display: string; lateralizable: boolean; snomed?: string }>;
    conditionShape: { idTemplate: string; note: string };
  };
  cases: DxVectorCase[];
}

// ---- Input construction ---------------------------------------------------
// Terse local builders, used ONLY to author the table below. They never reach
// the published JSON: every case is serialized in full.

/** A one-tooth mouth. The tooth defaults to present and natural (both fields
 *  omitted, which is how the payload expresses the default). */
const one = (toothNo: string, rec: ToothRecordJson): { teeth: Record<string, ToothRecordJson> } => ({
  teeth: { [toothNo]: rec },
});

type Authored = { id: string; why: string; input: { teeth: Record<string, ToothRecordJson> } };

/**
 * The cases, grouped by the rule each one pins. Ids are `<rule>-<branch>`, so a
 * consumer's failure report names the rule rather than a line number.
 */
const AUTHORED: Authored[] = [
  // ---- presence ----------------------------------------------------------
  {
    id: "presence-default-tooth-is-natural",
    why: "A record with no `toothSelection` is a present natural tooth: the finding derives. Absence of the field is the default, not a missing tooth.",
    input: one("16", { caries: ["caries-occlusal"] }),
  },
  {
    id: "presence-implant-suppresses-hard-tissue-findings",
    why: "An implant carries no enamel, dentine or pulp. Every hard-tissue finding on it is ignored — including caries charted there by mistake — because `isNaturalPresent` gates the whole block.",
    input: one("16", { toothSelection: "implant", caries: ["caries-occlusal"], calculus: true, pulpDx: "necrosis" }),
  },
  {
    id: "presence-missing-suppresses-hard-tissue-findings",
    why: "Same gate for a tooth that is simply not there (`none`).",
    input: one("16", { toothSelection: "none", caries: ["caries-occlusal"] }),
  },
  {
    id: "presence-under-gum-suppresses-hard-tissue-findings",
    why: "An unerupted tooth under the gum is charted but not examinable: the same gate applies.",
    input: one("16", { toothSelection: "tooth-under-gum", caries: ["caries-occlusal"] }),
  },

  // ---- tooth-status findings (their own presence semantics) ---------------
  {
    id: "status-tooth-loss",
    why: "An extraction socket IS the finding (K08.1). It is derived on a tooth the presence gate excludes, which is why the status findings sit outside that gate.",
    input: one("17", { toothSelection: "no-tooth-after-extraction" }),
  },
  {
    id: "status-retained-root",
    why: "A radix substrate is a retained root (K08.3).",
    input: one("17", { toothSubstrate: "radix" }),
  },
  {
    id: "status-retained-root-not-on-extraction-socket",
    why: "A socket that still carries a stale `radix` substrate is a lost tooth, NOT a retained root: the tooth is gone, so there is no root to retain. Only `toothLoss` derives.",
    input: one("17", { toothSelection: "no-tooth-after-extraction", toothSubstrate: "radix" }),
  },

  // ---- peri-implant (implant-only, uncoded at WHO) -----------------------
  {
    id: "periimplant-mucositis",
    why: "Peri-implant mucositis on an implant. The key has no WHO ICD-10 code at all, so the exporter emits NO Condition for it — the diagnosis is derived and then dropped when it cannot be coded. A consumer must reproduce the derivation and the drop.",
    input: one("46", { toothSelection: "implant", periImplant: "mucositis" }),
  },
  {
    id: "periimplant-peri-implantitis-mild",
    why: "All three peri-implantitis severities collapse to the one uncoded `periImplantitis` key; the severity lives on the axis Observation, not the diagnosis.",
    input: one("46", { toothSelection: "implant", periImplant: "peri-implantitis-mild" }),
  },
  {
    id: "periimplant-peri-implantitis-severe",
    why: "The severe grade collapses to the same key as the mild one — the pair with the case above is what shows the collapse is deliberate.",
    input: one("46", { toothSelection: "implant", periImplant: "peri-implantitis-severe" }),
  },
  {
    id: "periimplant-ignored-on-natural-tooth",
    why: "A `periImplant` value on a natural tooth is not a peri-implant disease. The table is consulted only inside the implant branch.",
    input: one("46", { periImplant: "peri-implantitis-severe" }),
  },

  // ---- enum tables -------------------------------------------------------
  {
    id: "root-caries-active",
    why: "Active root caries is caries of cementum (K02.2).",
    input: one("43", { rootCaries: "active" }),
  },
  {
    id: "root-caries-active-cavitated",
    why: "A cavitated active lesion is the same diagnosis as a non-cavitated one — cavitation is severity, not a different disease.",
    input: one("43", { rootCaries: "active-cavitated" }),
  },
  {
    id: "root-caries-arrested",
    why: "An arrested lesion gets its OWN code (K02.3), not the cementum one: it is the pair with the two cases above.",
    input: one("43", { rootCaries: "arrested" }),
  },
  {
    id: "wear-edge-attrition",
    why: "Incisal/occlusal attrition (K03.0) — the wear axis's own code, distinct from the cervical axis's.",
    input: one("11", { wearEdge: "attrition" }),
  },
  {
    id: "wear-edge-erosion",
    why: "Erosion charted on the incisal axis maps to the same K03.2 as cervical erosion — erosion is a cause, and the chart records where it shows.",
    input: one("11", { wearEdge: "erosion" }),
  },
  {
    id: "wear-cervical-abrasion",
    why: "Cervical abrasion gets its own code (K03.1), distinct from both erosion and abfraction on the same axis.",
    input: one("13", { wearCervical: "abrasion" }),
  },
  {
    id: "wear-cervical-abfraction",
    why: "Abfraction has no ICD-10 concept of its own and lands on K03.8, other specified diseases of hard tissues.",
    input: one("13", { wearCervical: "abfraction" }),
  },
  {
    id: "wear-both-axes-one-erosion-diagnosis",
    why: "Erosion on BOTH wear axes derives one diagnosis, not two: the keys are deduplicated per tooth before any Condition is built.",
    input: one("13", { wearEdge: "erosion", wearCervical: "erosion" }),
  },
  {
    id: "resorption-internal",
    why: "Internal resorption is pathological resorption of teeth (K03.3), derived from the type axis alone.",
    input: one("21", { resorptionType: "internal" }),
  },
  {
    id: "resorption-external-cervical",
    why: "External cervical resorption shares the one ICD-10 resorption code with the internal kind; the type stays on the axis Observation.",
    input: one("21", { resorptionType: "external-cervical" }),
  },
  {
    id: "discoloration-fluorosis",
    why: "Fluorosis is a developmental defect (K00.3 mottled teeth), not a post-eruptive stain.",
    input: one("12", { discoloration: "fluorosis" }),
  },
  {
    id: "discoloration-tetracycline",
    why: "Tetracycline staining is also developmental (K00.8), and distinct from fluorosis.",
    input: one("12", { discoloration: "tetracycline" }),
  },
  {
    id: "discoloration-nonvital-is-post-eruptive",
    why: "A non-vital tooth's discoloration is post-eruptive (K03.7) — the pair with the two developmental cases above is the point.",
    input: one("12", { discoloration: "nonvital" }),
  },
  {
    id: "discoloration-extrinsic-is-post-eruptive",
    why: "Extrinsic staining collapses to the same post-eruptive code as non-vital and `other`.",
    input: one("12", { discoloration: "extrinsic" }),
  },
  {
    id: "calculus-boolean",
    why: "Calculus is a deposit (K03.6) and the only boolean axis with a diagnosis of its own.",
    input: one("31", { calculus: true }),
  },

  // ---- pulp and apical ---------------------------------------------------
  {
    id: "pulp-reversible-pulpitis",
    why: "Reversible pulpitis is coded K04.0, the generic pulpitis concept — pair with the irreversible case below.",
    input: one("36", { pulpDx: "reversible-pulpitis" }),
  },
  {
    id: "pulp-irreversible-pulpitis",
    why: "Irreversible pulpitis shares K04.0 with the reversible kind — WHO ICD-10 has no reversibility split, and the AAE distinction stays on the axis Observation.",
    input: one("36", { pulpDx: "irreversible-pulpitis" }),
  },
  {
    id: "pulp-necrosis",
    why: "Necrosis gets its own code (K04.1).",
    input: one("36", { pulpDx: "necrosis" }),
  },
  {
    id: "apical-symptomatic",
    why: "Symptomatic apical periodontitis maps to the ACUTE code (K04.4); the AAE symptom axis is what decides acute vs chronic.",
    input: one("37", { apicalDx: "symptomatic-apical-periodontitis" }),
  },
  {
    id: "apical-asymptomatic",
    why: "Asymptomatic apical periodontitis maps to the CHRONIC code (K04.5) — the pair with the symptomatic case pins the direction.",
    input: one("37", { apicalDx: "asymptomatic-apical-periodontitis" }),
  },
  {
    id: "apical-acute-abscess",
    why: "Acute apical abscess is coded WITHOUT sinus (K04.7).",
    input: one("37", { apicalDx: "acute-apical-abscess" }),
  },
  {
    id: "apical-chronic-abscess",
    why: "Chronic apical abscess is coded WITH sinus (K04.6) — chronicity is what implies the drainage tract. The pair with the acute case pins the direction, which is the one an implementation is likely to swap.",
    input: one("37", { apicalDx: "chronic-apical-abscess" }),
  },
  {
    id: "apical-condensing-osteitis",
    why: "Condensing osteitis falls to K04.9, other and unspecified.",
    input: one("37", { apicalDx: "condensing-osteitis" }),
  },
  {
    id: "apical-cyst-replaces-the-apical-code",
    why: "A cyst lesion subtype REPLACES the apical diagnosis rather than adding to it: the record carries chronic apical periodontitis AND `periapicalType: cyst`, and only the radicular cyst (K04.8) derives.",
    input: one("37", { apicalDx: "asymptomatic-apical-periodontitis", periapicalType: "cyst" }),
  },
  {
    id: "apical-granuloma-does-not-replace",
    why: "A granuloma subtype does NOT replace it — only `cyst` does. The pair with the case above is what pins the asymmetry.",
    input: one("37", { apicalDx: "asymptomatic-apical-periodontitis", periapicalType: "granuloma" }),
  },

  // ---- fracture ----------------------------------------------------------
  {
    id: "fracture-mesial",
    why: "Any ONE of the three broken-crown flags is enough to derive a tooth fracture (S02.5); the flags are a predicate, not a severity.",
    input: one("11", { brokenMesial: true }),
  },
  {
    id: "fracture-all-three-is-one-diagnosis",
    why: "All three flags together still derive ONE fracture: the three-way OR is a predicate, not three findings.",
    input: one("11", { brokenMesial: true, brokenIncisal: true, brokenDistal: true }),
  },

  // ---- caries depth refinement ------------------------------------------
  {
    id: "caries-detail-no-depth-evidence",
    why: "Caries with neither a radiographic depth nor a severity score has an unknown depth: the Condition stays at the unrefined K02. The surface type is still derived, from the charted surfaces.",
    input: one("26", { caries: ["caries-occlusal"] }),
  },
  {
    id: "caries-detail-radiographic-depth-wins",
    why: "Radiographic depth is read FIRST: D1 is dentine even though the ICDAS severity 2 would say enamel. Pair with the next case.",
    input: one("26", { caries: ["caries-occlusal"], radiographicDepth: { occlusal: "D1" }, cariesSeverity: { occlusal: 2 } }),
  },
  {
    id: "caries-detail-severity-fallback-enamel",
    why: "With no radiographic depth, ICDAS 1-3 is enamel. Same severity as the case above, opposite outcome — which is what shows the radiograph is the one that wins.",
    input: one("26", { caries: ["caries-occlusal"], cariesSeverity: { occlusal: 2 } }),
  },
  {
    id: "caries-detail-severity-fallback-dentine",
    why: "ICDAS 4-6 is dentine. The 3/4 boundary is the one a reimplementation gets off by one.",
    input: one("26", { caries: ["caries-occlusal"], cariesSeverity: { occlusal: 4 } }),
  },
  {
    id: "caries-detail-filled-surface-severity-ignored",
    why: "THE one invisible predicate. On a surface carrying a direct restoration, `cariesSeverity` holds a CARS activity score, not an ICDAS depth — so it is NOT read as a depth, and the Condition stays at the unrefined K02. Reading it would publish a confident `K02.1 caries of dentine` from a number that never spoke about depth, and a legacy payload's hydrate infers the score 3 on exactly these surfaces. Pair with the enamel-fallback case: identical severity, opposite handling.",
    input: one("26", {
      caries: ["caries-occlusal"],
      cariesSeverity: { occlusal: 5 },
      fillingSurfaces: ["occlusal"],
      fillingMaterial: "composite",
      fillingSurfaceMaterials: { occlusal: "composite" },
    }),
  },
  {
    id: "caries-detail-radiographic-depth-still-read-on-a-filled-surface",
    why: "A radiograph measures depth whether or not the surface is filled, so it IS read there. Only the severity fallback is suppressed. Pair with the case above.",
    input: one("26", {
      caries: ["caries-occlusal"],
      cariesSeverity: { occlusal: 5 },
      radiographicDepth: { occlusal: "D2" },
      fillingSurfaces: ["occlusal"],
      fillingMaterial: "composite",
      fillingSurfaceMaterials: { occlusal: "composite" },
    }),
  },
  {
    id: "caries-detail-deepest-surface-wins",
    why: "One tooth, one Condition, so the tooth takes its DEEPEST involvement: dentine mesially outranks enamel occlusally.",
    input: one("26", { caries: ["caries-occlusal", "caries-mesial"], cariesSeverity: { occlusal: 2, mesial: 5 } }),
  },
  {
    id: "caries-detail-surface-type-pit-fissure",
    why: "The surface type is pit-and-fissure when an occlusal surface is among the DEEPEST ones — not when it is merely charted.",
    input: one("26", { caries: ["caries-occlusal", "caries-mesial"], cariesSeverity: { occlusal: 5, mesial: 5 } }),
  },
  {
    id: "caries-detail-surface-type-smooth-when-occlusal-is-shallower",
    why: "The same two surfaces with the occlusal one SHALLOWER: the deepest pool is mesial alone, so the type is smooth. Pair with the case above — it pins that the pool is the deepest surfaces, not every charted surface.",
    input: one("26", { caries: ["caries-occlusal", "caries-mesial"], cariesSeverity: { occlusal: 2, mesial: 5 } }),
  },
  {
    id: "caries-detail-surface-type-from-all-surfaces-when-no-depth-known",
    why: "With no depth evidence anywhere, the pool falls back to EVERY charted surface — so a charted occlusal surface makes the type pit-and-fissure even though no depth is known.",
    input: one("26", { caries: ["caries-occlusal", "caries-mesial"] }),
  },
  {
    id: "caries-detail-severity-zero-is-not-a-depth",
    why: "Severity 0 means unscored, not shallow: it yields no depth at all.",
    input: one("26", { caries: ["caries-mesial"], cariesSeverity: { mesial: 0 } }),
  },

  // ---- overrides ---------------------------------------------------------
  {
    id: "override-suppress",
    why: "A clinician can un-code a derived finding. `suppress` removes the key before any Condition is built.",
    input: one("16", { caries: ["caries-occlusal"], dxOverrides: { caries: "suppress" } }),
  },
  {
    id: "override-add-on-a-present-tooth",
    why: "`add` injects a diagnosis the chart does not imply — here calculus without the boolean.",
    input: one("16", { dxOverrides: { calculus: "add" } }),
  },
  {
    id: "override-add-refused-on-an-absent-tooth",
    why: "`add` is refused where the presence gate already refused the finding: a missing tooth cannot acquire caries by override. `suppress` still applies there, which is the asymmetry the next case pins.",
    input: one("16", { toothSelection: "none", dxOverrides: { caries: "add" } }),
  },
  {
    id: "override-suppress-applies-on-an-absent-tooth",
    why: "A socket's `toothLoss` CAN be suppressed even though `add` is refused on the same tooth — suppress is always allowed, because un-coding is never an invention.",
    input: one("17", { toothSelection: "no-tooth-after-extraction", dxOverrides: { toothLoss: "suppress" } }),
  },
  {
    id: "override-unknown-key-ignored",
    why: "An override naming a key that is not in the catalog is ignored rather than rejected: a chart from a newer engine must stay readable.",
    input: one("16", { caries: ["caries-occlusal"], dxOverrides: { notADiagnosis: "add" } }),
  },

  // ---- multiplicity ------------------------------------------------------
  {
    id: "multiple-diagnoses-on-one-tooth",
    why: "One tooth can carry several diagnoses, each its own Condition. Their order follows the derivation, which a consumer must reproduce for the ids to match.",
    input: one("36", { caries: ["caries-occlusal"], calculus: true, pulpDx: "necrosis", wearEdge: "attrition" }),
  },
  {
    id: "multiple-teeth",
    why: "Teeth are visited in the payload's own key order, and each contributes its own diagnoses.",
    input: {
      teeth: {
        "16": { caries: ["caries-occlusal"] },
        "17": { toothSelection: "no-tooth-after-extraction" },
        "46": { toothSelection: "implant", periImplant: "mucositis" },
      },
    },
  },
  {
    id: "empty-mouth",
    why: "A chart with no teeth derives nothing. The degenerate case, stated so nobody has to guess whether it is an error.",
    input: { teeth: {} },
  },
];

/**
 * Build the published diagnosis contract.
 *
 * Case order is the authored order — grouped by the rule each case pins —
 * because a reader working through the file is reading the rules, not looking a
 * case up by id. Deterministic either way: `AUTHORED` is a static array.
 */
export function buildDxSpec(): DxSpec {
  return {
    specVersion: DX_SPEC_VERSION,
    notice:
      "GENERATED from src/dx/ by `npm run spec:dx` — do not edit by hand; " +
      "src/__tests__/spec-dx.test.ts fails if any published expectation stops matching the live derivation. " +
      "Each `input` is a complete payload: feed it verbatim, compare against `expected`, and report failures by `id`. " +
      "A derived diagnosis whose catalog entry has no `icd10` is dropped by the exporter — it is derived and then not coded.",
    systems: { icd10: ICD10_SYSTEM, snomed: SNOMED_SYSTEM, fdi: FDI_SYSTEM },
    codes: DX_CODES,
    whoRefinement: { caries: { depth: WHO_CARIES } },
    notDerivedPerTooth: [
      {
        key: "periodontitis",
        reason:
          "Whole-mouth, not per-tooth: derived by the 2017 classification (spec/perio-classification-vectors.json) and emitted as the single periodontal Condition, never by the per-tooth derivation.",
      },
      {
        key: "gingivitis",
        reason:
          "Whole-mouth, same path as periodontitis — the 2017 classification's `gingivitis` diagnosis emits K05.1.",
      },
    ],
    conditionShape: {
      idTemplate: "odontogram-dx-{key}-{toothNo}",
      note:
        "One Condition per derived diagnosis. `code.coding[0]` is the WHO ICD-10 code refined per `whoRefinement`, with `code.text` its display; " +
        "`bodySite[0].coding[0]` is the tooth, under the FDI system, using the ISO 3950 deciduous number when the tooth is charted as a milk tooth; " +
        "`subject.reference` is the bundle's subject. A key with no `icd10` emits nothing.",
    },
    caseConditions: {
      laterality: [...VALID_LATERALITY],
      lateralityCodeTemplate: "laterality:{laterality}",
      lateralityDisplays: CASE_LATERALITY_DISPLAY,
      codes: CASE_DX_CODES,
      conditionShape: {
        idTemplate: "odontogram-case-{key}",
        note:
          "One patient-level Condition per authored case condition, emitted in this catalog's own key order. " +
          `\`code.coding[0]\` is the WHO ICD-10 code with \`code.text\` its display; there is NO tooth bodySite — these are not tooth-linked. ` +
          `A laterality other than "unspecified" rides on \`bodySite[0].coding[0]\` as \`${LOCAL_SYSTEM}\` code \`laterality:<value>\`, ` +
          "and is forced to \"unspecified\" (so no bodySite at all) on a key whose `lateralizable` is false. " +
          "A value outside the laterality enum is ignored rather than rejected.",
      },
    },
    cases: AUTHORED.map((c) => ({
      id: c.id,
      why: c.why,
      input: c.input,
      expected: deriveDentalDiagnoses(c.input),
    })),
  };
}

/**
 * The laterality displays the exporter writes. Restated here rather than
 * imported because `toFhirCase.ts` keeps its copy module-private, and widening
 * that export only to feed the spec would be the tail wagging the dog —
 * `spec-dx.test.ts` asserts this table against the exporter's actual output
 * instead, which is the stronger check either way.
 */
const CASE_LATERALITY_DISPLAY: Record<Exclude<Laterality, "unspecified">, string> = {
  left: "Left", right: "Right", bilateral: "Bilateral",
};

/** Every catalog key, for the coverage assertion. */
export const ALL_DIAGNOSIS_KEYS = Object.keys(DX_CODES) as DiagnosisKey[];
