// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

/**
 * The PUBLISHED conformance vectors for the 2017 World Workshop periodontal
 * classification — one input/output pair per branch of
 * `derivePerioClassification`, in a form a second implementation can be tested
 * against verbatim.
 *
 * WHY THIS EXISTS. `spec/axes.json` and `spec/payload.schema.json` publish the
 * data; this publishes the BEHAVIOUR. The staging rules are not a vocabulary a
 * consumer can look up — they are twenty-odd thresholds and escalations whose
 * interactions decide a clinical diagnosis. Any second implementation (the
 * planned `odontogram` R package first) has to reproduce them exactly, and the
 * only honest way to know it does is to run the same inputs through both.
 *
 * The concrete case for it: PR #41 fixed a real staging bug — periodontitis
 * tooth loss of 1-4 teeth failed to raise the stage to III. An independent
 * reimplementation of `deriveStage` would have carried that bug too, and
 * nothing would have signalled it when the TypeScript side was fixed. With
 * these vectors the R side fails the moment it disagrees, and the fix has one
 * home: the derivation changes, the vectors are regenerated, and every
 * implementation sees the delta in one reviewable diff.
 *
 * EVERY INPUT IS COMPLETE AND SELF-CONTAINED. The mouths are small and
 * purpose-built — six to twelve teeth, chosen so the arithmetic in each case is
 * checkable by eye (1 of 6 affected is 17%, localized; 3 of 6 is 50%,
 * generalized) — and every tooth the derivation looks at is written out. A
 * consumer feeds a case in as it stands; nothing has to be reconstructed from a
 * helper, a default or a convention.
 *
 * THE EXPECTED OUTPUTS ARE NOT HAND-WRITTEN. They are produced by running the
 * engine's own `derivePerioClassification` over each input at generation time,
 * which is what makes the file a faithful record rather than a second opinion
 * about what the rules ought to say. Its value as a test comes from being
 * FROZEN: `spec-perio-vectors.test.ts` fails whenever the live derivation stops
 * agreeing with the published file, so a change in clinical behaviour cannot
 * reach a release without someone regenerating these vectors and reviewing the
 * diff.
 *
 * PURE: no DOM, no `Date`, no randomness, no engine state.
 */

import { PAYLOAD_VERSION, PERIO_SITES } from "../state/payload";
import {
  buildDerivationInputFromPayload,
  ALL_TEETH_FDI, INTERDENTAL_SITES, BUCCAL_ORAL_SITES,
} from "../fhir/toFhirPerio";
import {
  derivePerioClassification,
  PERIO_DIAGNOSES, PERIO_STAGES, PERIO_GRADES, PERIO_EXTENTS,
  type PerioClassification, type PerioDerivationInput, type PerioMetaInput,
  type ToothDerivationInput,
} from "../perioClassification";

/**
 * Version of the VECTOR FORMAT — the shape of this document, not the clinical
 * rules it records. Bump it only on a breaking change to the shape; a changed
 * expectation is a content change, visible in the diff, and does not touch it.
 *
 * Deliberately not the package version, for the same reason `axes.json` carries
 * none: it would rewrite the artifact on every release.
 */
export const PERIO_VECTORS_VERSION = "1.1.0";

/** One published case: a complete input, why it exists, and what the engine derives from it. */
export interface PerioVectorCase {
  /** Stable id. An implementation reports failures by it, so it never changes meaning. */
  id: string;
  /** The branch this case pins, and the rule behind it. */
  why: string;
  input: PerioDerivationInput;
  expected: PerioClassification;
}

/**
 * One published REDUCTION case: a complete chart payload and the
 * `PerioDerivationInput` the engine reduces it to.
 *
 * `cases` below publishes the derivation; this publishes the step BEFORE it.
 * The two are separate on purpose — the derivation is clinical rules over
 * already-reduced numbers, the reduction is which numbers those are — and the
 * reduction was the half with nothing published at all. A second implementation
 * holding itself to `cases` alone can get every staging rule right and still
 * stage the wrong mouth: the reduction decides whether an extraction socket
 * counts as a present tooth (it does), which four of the six sites are
 * "interdental" (MB/DB/ML/DL), whether %BOP is rounded (to one decimal), and
 * what each unset case field defaults to.
 */
export interface PerioReductionCase {
  /** Stable id. An implementation reports failures by it, so it never changes meaning. */
  id: string;
  /** The reduction decision this case pins, and the rule behind it. */
  why: string;
  /** A complete chart payload, exactly as the engine serializes one. */
  payload: { version: string; globals: Record<string, boolean>; teeth: Record<string, unknown>; case?: Record<string, unknown> };
  expected: PerioDerivationInput;
}

export interface PerioVectors {
  vectorsVersion: string;
  notice: string;
  axes: {
    diagnosis: readonly string[];
    stage: readonly string[];
    grade: readonly string[];
    extent: readonly string[];
  };
  /**
   * The site groupings and tooth order the reduction uses. Published as data
   * because every reduction case depends on them and a consumer should not have
   * to infer them from the expectations.
   */
  reduction: {
    sites: readonly string[];
    interdentalSites: readonly string[];
    buccalOralSites: readonly string[];
    teethInOrder: readonly number[];
    presentSelections: { note: string; absent: readonly string[] };
    cases: PerioReductionCase[];
  };
  cases: PerioVectorCase[];
}

// ---- Input construction ---------------------------------------------------
// Terse local builders, used ONLY to author the table below. They never reach
// the published JSON: every case is serialized in full, so a consumer sees the
// complete input and not these shorthands.

/** A present tooth with no findings. */
const t = (toothNo: number, over: Partial<ToothDerivationInput> = {}): ToothDerivationInput => ({
  toothNo, interdentalCal: 0, buccalOralCal: 0, maxPd: 0, present: true, ...over,
});

/** An absent tooth (missing or implant) — carries no attachment to lose. */
const gone = (toothNo: number): ToothDerivationInput => t(toothNo, { present: false });

/** Case metadata with nothing charted — the "no risk factors known" baseline. */
const noMeta = (over: Partial<PerioMetaInput> = {}): PerioMetaInput => ({
  age: null, maxRblPercent: null, toothLossPerio: null,
  smokingStatus: "unknown", cigarettesPerDay: null,
  diabetesStatus: "unknown", hba1c: null, ...over,
});

/**
 * A six-tooth mouth spanning both arches, with 16 and 26 NON-adjacent and
 * 11/21 adjacent across the midline — the three adjacency relations the
 * primary case definition turns on, in one dentition.
 */
const SIX = [16, 11, 21, 26, 46, 36];
const sixTeeth = (over: Record<number, Partial<ToothDerivationInput>> = {}) =>
  SIX.map(n => t(n, over[n] ?? {}));

/** A full-quadrant-ish twelve-tooth mouth, for the extent percentages. */
const TWELVE = [16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26];
const twelveTeeth = (over: Record<number, Partial<ToothDerivationInput>> = {}) =>
  TWELVE.map(n => t(n, over[n] ?? {}));

/** CAL on two non-adjacent teeth — the minimum that makes a case periodontitis. */
const PERIODONTITIS_PAIR = { 16: { interdentalCal: 2, maxPd: 4 }, 26: { interdentalCal: 2, maxPd: 4 } };

type Authored = { id: string; why: string; input: PerioDerivationInput };

/**
 * The cases, grouped by the function whose branch each one pins. Ids are
 * `<function>-<branch>`; a consumer's failure report then names the rule, not a
 * line number.
 */
const AUTHORED: Authored[] = [
  // ---- deriveDiagnosis ---------------------------------------------------
  {
    id: "diagnosis-health",
    why: "No attachment loss and %BOP under 10 — periodontal health.",
    input: { teeth: sixTeeth(), bopPercent: 4, maxFurcation: null, meta: noMeta() },
  },
  {
    id: "diagnosis-gingivitis-at-threshold",
    why: "%BOP exactly 10 with no qualifying CAL — gingivitis. The threshold is inclusive.",
    input: { teeth: sixTeeth(), bopPercent: 10, maxFurcation: null, meta: noMeta() },
  },
  {
    id: "diagnosis-gingivitis-below-threshold",
    why: "%BOP 9.9 — just under the inclusive threshold, so health, not gingivitis.",
    input: { teeth: sixTeeth(), bopPercent: 9.9, maxFurcation: null, meta: noMeta() },
  },
  {
    id: "diagnosis-periodontitis-nonadjacent-pair",
    why: "Interdental CAL >= 1mm at two NON-adjacent teeth (16 and 26) — the 2017 primary case definition.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 40, maxFurcation: null, meta: noMeta() },
  },
  {
    id: "diagnosis-periodontitis-cal-1mm-exactly",
    why: "CAL of exactly 1mm qualifies — the interdental threshold is inclusive.",
    input: {
      teeth: sixTeeth({ 16: { interdentalCal: 1 }, 26: { interdentalCal: 1 } }),
      bopPercent: 20, maxFurcation: null, meta: noMeta(),
    },
  },
  {
    id: "diagnosis-not-periodontitis-single-tooth",
    why: "CAL at ONE tooth only. An isolated defect is not a periodontitis case; with %BOP over 10 it reads as gingivitis.",
    input: {
      teeth: sixTeeth({ 16: { interdentalCal: 6, maxPd: 8 } }),
      bopPercent: 30, maxFurcation: null, meta: noMeta(),
    },
  },
  {
    id: "diagnosis-not-periodontitis-adjacent-only",
    why: "CAL confined to ADJACENT teeth (11 and 21, consecutive across the midline). More consistent with local trauma than a periodontitis case — the pattern, not the magnitude, decides.",
    input: {
      teeth: sixTeeth({ 11: { interdentalCal: 6, maxPd: 5 }, 21: { interdentalCal: 6, maxPd: 5 } }),
      bopPercent: 30, maxFurcation: null, meta: noMeta(),
    },
  },
  {
    id: "diagnosis-periodontitis-buccal-oral-fallback",
    why: "No interdental loss, but two teeth with buccal/oral CAL >= 3mm AND PD > 3mm — the fallback for an intact papilla with frank buccal attachment loss and a true pocket.",
    input: {
      teeth: sixTeeth({ 16: { buccalOralCal: 3, maxPd: 4 }, 46: { buccalOralCal: 4, maxPd: 5 } }),
      bopPercent: 25, maxFurcation: null, meta: noMeta({ maxRblPercent: 20 }),
    },
  },
  {
    id: "diagnosis-not-periodontitis-buccal-oral-one-tooth",
    why: "Only ONE tooth meets the buccal/oral fallback — it needs two.",
    input: {
      teeth: sixTeeth({ 16: { buccalOralCal: 5, maxPd: 6 } }),
      bopPercent: 5, maxFurcation: null, meta: noMeta(),
    },
  },
  {
    id: "diagnosis-not-periodontitis-buccal-oral-shallow-pocket",
    why: "Two teeth with buccal/oral CAL >= 3mm but PD of exactly 3 — the fallback needs PD STRICTLY over 3mm, so recession without a pocket does not qualify.",
    input: {
      teeth: sixTeeth({ 16: { buccalOralCal: 5, maxPd: 3 }, 46: { buccalOralCal: 5, maxPd: 3 } }),
      bopPercent: 5, maxFurcation: null, meta: noMeta(),
    },
  },
  {
    id: "diagnosis-absent-teeth-ignored",
    why: "CAL on two non-adjacent teeth that are NOT present. A missing tooth or an implant carries no periodontal attachment, so stale readings on it must not make a case.",
    input: {
      teeth: [
        { ...gone(16), interdentalCal: 7, maxPd: 9 },
        { ...gone(26), interdentalCal: 7, maxPd: 9 },
        t(11), t(21), t(46), t(36),
      ],
      bopPercent: 3, maxFurcation: null, meta: noMeta(),
    },
  },

  // ---- deriveStage -------------------------------------------------------
  {
    id: "stage-indeterminate",
    why: "Periodontitis by the buccal/oral fallback, with no interdental CAL and no %RBL charted — neither staging input exists, so the stage is unknown rather than I.",
    input: {
      teeth: sixTeeth({ 16: { buccalOralCal: 4, maxPd: 4 }, 46: { buccalOralCal: 4, maxPd: 4 } }),
      bopPercent: 20, maxFurcation: null, meta: noMeta(),
    },
  },
  {
    id: "stage-I-from-cal",
    why: "Worst interdental CAL 1-2mm, nothing escalating — stage I.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }) },
  },
  {
    id: "stage-II-from-cal",
    why: "Worst interdental CAL in the 3-4mm band — stage II, with no complexity factor or tooth loss to escalate it.",
    input: {
      teeth: sixTeeth({ 16: { interdentalCal: 4, maxPd: 5 }, 26: { interdentalCal: 3, maxPd: 4 } }),
      bopPercent: 30, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "stage-III-from-cal",
    why: "Worst interdental CAL >= 5mm — stage III.",
    input: {
      teeth: sixTeeth({ 16: { interdentalCal: 6, maxPd: 5 }, 26: { interdentalCal: 5, maxPd: 5 } }),
      bopPercent: 40, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "stage-II-from-rbl-over-cal",
    why: "CAL gives band I (2mm) but %RBL of 25 gives band II — the HIGHER of the two wins.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null, meta: noMeta({ maxRblPercent: 25, toothLossPerio: 0 }) },
  },
  {
    id: "stage-III-from-rbl-over-cal",
    why: "CAL gives band I but %RBL over 33 gives band III.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null, meta: noMeta({ maxRblPercent: 55, toothLossPerio: 0 }) },
  },
  {
    id: "stage-I-rbl-band-floor",
    why: "%RBL of 14 is band I — under the 15% band-II floor. Every non-null %RBL has a band, so this does not read as 'not charted'.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null, meta: noMeta({ maxRblPercent: 14, toothLossPerio: 0 }) },
  },
  {
    id: "stage-III-from-deep-pocket",
    why: "CAL gives band I, but a PD of 6mm is a stage-III complexity factor. Complexity only escalates — it never lowers a band.",
    input: {
      teeth: sixTeeth({ 16: { interdentalCal: 2, maxPd: 6 }, 26: { interdentalCal: 2, maxPd: 4 } }),
      bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "stage-I-pocket-below-complexity-threshold",
    why: "Deepest PD 5mm — under the 6mm complexity threshold, so no escalation.",
    input: {
      teeth: sixTeeth({ 16: { interdentalCal: 2, maxPd: 5 }, 26: { interdentalCal: 2, maxPd: 5 } }),
      bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "stage-III-from-furcation",
    why: "Glickman grade II furcation involvement is a stage-III complexity factor, independent of CAL.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: 2, meta: noMeta({ toothLossPerio: 0 }) },
  },
  {
    id: "stage-I-furcation-grade-I-only",
    why: "Grade I furcation is below the escalation threshold (>= II).",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: 1, meta: noMeta({ toothLossPerio: 0 }) },
  },
  {
    id: "stage-III-from-tooth-loss-1",
    why: "ONE tooth lost to periodontitis raises the stage to at least III, even though CAL alone gives I. Stages I and II are defined by NO such loss (Tonetti, Greenwell & Kornman 2018, Table 3). This is the branch PR #41 fixed; pair it with stage-I-from-cal, which differs only in this field.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 1 }) },
  },
  {
    id: "stage-III-from-tooth-loss-4",
    why: "Four teeth lost is the top of the stage-III band — still III, not yet IV.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 4 }) },
  },
  {
    id: "stage-IV-from-tooth-loss-5",
    why: "Five teeth lost to periodontitis is the stage-IV criterion, and overrides any lower band.",
    input: { teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 5 }) },
  },
  {
    id: "stage-absent-tooth-cal-excluded",
    why: "A tooth charted with 9mm CAL and a 9mm pocket, then marked missing. Its readings must not stage the case — staging reduces over PRESENT teeth only.",
    input: {
      teeth: [
        { ...gone(36), interdentalCal: 9, maxPd: 9 },
        t(16, { interdentalCal: 2, maxPd: 4 }), t(26, { interdentalCal: 2, maxPd: 4 }),
        t(11), t(21), t(46),
      ],
      bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },

  // ---- deriveGrade -------------------------------------------------------
  {
    id: "grade-indeterminate",
    why: "Age is known but %RBL is not, so there is no direct ratio to compute, and both risk-factor statuses are unknown — the rate of progression cannot be judged at all. Note this is NOT grade A: 'unknown' and 'does not escalate' are different answers.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 45, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-A-direct",
    why: "%RBL / age = 10/50 = 0.2, under 0.25 — slow progression, grade A.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 50, maxRblPercent: 10, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-B-direct",
    why: "%RBL / age = 20/50 = 0.4, in [0.25, 1.0] — grade B.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 50, maxRblPercent: 20, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-C-direct",
    why: "%RBL / age = 60/40 = 1.5, over 1.0 — rapid progression, grade C.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 40, maxRblPercent: 60, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-direct-null-at-age-zero",
    why: "Age 0 with %RBL charted. The ratio is undefined, so the direct bucket stays null rather than dividing by zero; with both statuses unknown the grade is indeterminate.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 0, maxRblPercent: 40, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-B-baseline-no-direct",
    why: "A known non-escalating status (never smoked) with no direct ratio. The baseline is B, not A — absence of a risk factor is not evidence of slow progression.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ smokingStatus: "never", toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-B-smoking-light",
    why: "Current smoker under 10 cigarettes/day — grade modifier B.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 50, maxRblPercent: 10, smokingStatus: "current", cigarettesPerDay: 5, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-C-smoking-heavy",
    why: "Current smoker at 10/day — modifier C, which overrides a direct bucket of A. The grade is the WORST of the three.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 50, maxRblPercent: 10, smokingStatus: "current", cigarettesPerDay: 10, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-B-diabetes-controlled",
    why: "Diabetes with HbA1c under 7% — modifier B.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 50, maxRblPercent: 10, diabetesStatus: "present", hba1c: 6.4, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-C-diabetes-uncontrolled",
    why: "Diabetes with HbA1c at 7.0% — modifier C. The threshold is inclusive.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 50, maxRblPercent: 10, diabetesStatus: "present", hba1c: 7, toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-A-survives-known-negative-statuses",
    why: "A direct bucket of A with both statuses known and non-escalating stays A — the modifiers raise a grade, they never lower the direct ratio.",
    input: {
      teeth: sixTeeth(PERIODONTITIS_PAIR), bopPercent: 20, maxFurcation: null,
      meta: noMeta({ age: 50, maxRblPercent: 10, smokingStatus: "former", diabetesStatus: "none", toothLossPerio: 0 }),
    },
  },
  {
    id: "grade-on-health-still-derived",
    why: "A healthy case still carries a grade. Stage and extent are 'na' because there is no periodontitis to stage, but the rate-of-progression factors are case metadata and are reported regardless.",
    input: {
      teeth: sixTeeth(), bopPercent: 2, maxFurcation: null,
      meta: noMeta({ age: 45, maxRblPercent: 50, smokingStatus: "current", cigarettesPerDay: 20 }),
    },
  },

  // ---- deriveExtent ------------------------------------------------------
  {
    id: "extent-localized",
    why: "2 of 12 present teeth affected = 17%, under the 30% threshold — localized. Not a molar-incisor pattern, because 13 is a canine. The two affected teeth are three positions apart, so the case qualifies as periodontitis in the first place — with 16 and 15 it would not, and the extent would be 'na'.",
    input: {
      teeth: twelveTeeth({ 16: { interdentalCal: 3, maxPd: 5 }, 13: { interdentalCal: 3, maxPd: 5 } }),
      bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "extent-generalized-at-threshold",
    why: "4 of 12 affected = 33%, at or over 30% — generalized. Includes a premolar, so the molar-incisor check does not catch it first.",
    input: {
      teeth: twelveTeeth({
        16: { interdentalCal: 3, maxPd: 5 }, 14: { interdentalCal: 3, maxPd: 5 },
        24: { interdentalCal: 3, maxPd: 5 }, 26: { interdentalCal: 3, maxPd: 5 },
      }),
      bopPercent: 35, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "extent-molar-incisor",
    why: "Affected teeth are molars and incisors ONLY, with at least one of each — the distinctive molar-incisor pattern.",
    input: {
      teeth: twelveTeeth({
        16: { interdentalCal: 5, maxPd: 6 }, 26: { interdentalCal: 5, maxPd: 6 },
        11: { interdentalCal: 4, maxPd: 5 },
      }),
      bopPercent: 30, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "extent-molar-incisor-not-gated-by-percentage",
    why: "6 of 12 affected = 50%, which would read as generalized — but the affected set is purely molars and incisors, and the molar-incisor pattern is checked FIRST and unconditionally. It is defined by WHICH teeth are spared (canines, premolars), not by how few are affected.",
    input: {
      teeth: twelveTeeth({
        16: { interdentalCal: 5, maxPd: 6 }, 26: { interdentalCal: 5, maxPd: 6 },
        12: { interdentalCal: 4, maxPd: 5 }, 11: { interdentalCal: 4, maxPd: 5 },
        21: { interdentalCal: 4, maxPd: 5 }, 22: { interdentalCal: 4, maxPd: 5 },
      }),
      bopPercent: 45, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "extent-molars-only-is-not-molar-incisor",
    why: "Molars only, no incisor involved — the pattern needs both, so this falls through to the percentage split (2 of 12 = 17%, localized).",
    input: {
      teeth: twelveTeeth({ 16: { interdentalCal: 5, maxPd: 6 }, 26: { interdentalCal: 5, maxPd: 6 } }),
      bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "extent-incisors-only-is-not-molar-incisor",
    why: "Incisors only — likewise not the pattern. 12 and 22 are non-adjacent, so the case still qualifies as periodontitis.",
    input: {
      teeth: twelveTeeth({ 12: { interdentalCal: 4, maxPd: 5 }, 22: { interdentalCal: 4, maxPd: 5 } }),
      bopPercent: 20, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
  {
    id: "extent-percentage-over-present-teeth-only",
    why: "2 affected of 6 PRESENT (33%, generalized), in a mouth of 12 positions where 6 are missing. The denominator is present teeth, not charted positions — otherwise every extraction would dilute the extent.",
    input: {
      teeth: [
        t(16, { interdentalCal: 3, maxPd: 5 }), t(14, { interdentalCal: 3, maxPd: 5 }),
        t(13), t(23), t(11), t(21),
        gone(15), gone(12), gone(22), gone(24), gone(25), gone(26),
      ],
      bopPercent: 35, maxFurcation: null, meta: noMeta({ toothLossPerio: 0 }),
    },
  },
];

// ---- Reduction cases -------------------------------------------------------
// Complete chart payloads, each pinning one decision the payload -> input
// reduction makes. Small mouths, so the arithmetic is checkable by eye.

type AuthoredReduction = {
  id: string;
  why: string;
  payload: PerioReductionCase["payload"];
};

/** A chart payload carrying the given teeth, and optionally a case block. */
const chart = (
  teeth: Record<string, unknown>,
  caseBlock?: Record<string, unknown>,
): PerioReductionCase["payload"] =>
  caseBlock
    ? { version: PAYLOAD_VERSION, globals: {}, teeth, case: caseBlock }
    : { version: PAYLOAD_VERSION, globals: {}, teeth };

const AUTHORED_REDUCTIONS: AuthoredReduction[] = [
  {
    id: "reduction-empty-chart",
    why: "An empty chart still reduces to all 32 positions, each present with zero attachment loss, and a %BOP of 0 rather than undefined. The denominator is zero charted sites, and the reduction states 0 rather than dividing — the degenerate case every implementation gets to decide for itself unless it is published.",
    payload: chart({}),
  },
  {
    id: "reduction-cal-is-pd-plus-gm",
    why: "CAL is derived, never stored: pd 5 with a gingival margin of +2 (recession) is 7 mm of attachment loss. The margin is signed, so a pseudopocket subtracts.",
    payload: chart({ "16": { perio: { pd: { MB: 5 }, gm: { MB: 2 }, bop: [], sup: [] } } }),
  },
  {
    id: "reduction-pseudopocket-subtracts",
    why: "The same 5 mm pocket with a margin of -2 (gingiva coronal to the CEJ) is only 3 mm of attachment loss. Pair with the case above: the one input that moves is the sign, and reading it unsigned would overstate the stage.",
    payload: chart({ "16": { perio: { pd: { MB: 5 }, gm: { MB: -2 }, bop: [], sup: [] } } }),
  },
  {
    id: "reduction-missing-margin-defaults-to-zero",
    why: "A site with a depth but no charted margin reduces as if the margin were 0 — absence of a margin is not absence of the site.",
    payload: chart({ "16": { perio: { pd: { MB: 5 } } } }),
  },
  {
    id: "reduction-interdental-and-buccal-oral-are-separate-maxima",
    why: "The four approximal sites (MB/DB/ML/DL) and the two mid sites (B/L) reduce to two INDEPENDENT worst values, because the 2017 primary case definition is about interdental attachment loss specifically. Here the worst interdental is 6 and the worst buccal/oral is 9: an implementation taking one maximum over all six sites would report 9 as interdental and stage the case too high.",
    payload: chart({
      "16": { perio: { pd: { MB: 4, DB: 6, B: 9, L: 3 }, gm: {}, bop: [], sup: [] } },
    }),
  },
  {
    id: "reduction-max-pd-spans-all-six-sites",
    why: "maxPd, unlike CAL, is the worst RAW depth over any of the six sites with no site grouping at all — the 9 above is the tooth's maxPd even though it is a buccal site.",
    payload: chart({
      "16": { perio: { pd: { MB: 4, DB: 6, B: 9, L: 3 }, gm: { MB: 3 }, bop: [], sup: [] } },
    }),
  },
  {
    id: "reduction-extraction-socket-counts-as-present",
    why: "THE presence rule that surprises. Only `none` (missing) and `implant` are absent; an extraction socket and an unerupted tooth under the gum count as PRESENT, because the reduction mirrors the on-screen classification and `isToothPresent` treats them that way. Presence is the extent denominator, so getting it wrong moves localized to generalized and back.",
    payload: chart({
      "16": { toothSelection: "no-tooth-after-extraction" },
      "17": { toothSelection: "tooth-under-gum" },
      "26": { toothSelection: "none" },
      "27": { toothSelection: "implant" },
    }),
  },
  {
    id: "reduction-bop-percent-is-whole-mouth-and-rounded",
    why: "%BOP is one number for the whole mouth — bleeding charted sites over charted sites, across every tooth, not a per-tooth average — and it is rounded to ONE decimal. Here 1 of 3 charted sites bleeds: 33.3, not 33 and not 33.333.",
    payload: chart({
      "16": { perio: { pd: { MB: 4, DB: 4 }, gm: {}, bop: ["MB"], sup: [] } },
      "26": { perio: { pd: { MB: 4 }, gm: {}, bop: [], sup: [] } },
    }),
  },
  {
    id: "reduction-bop-on-an-uncharted-site-is-ignored",
    why: "Bleeding recorded on a site with no depth is not counted — neither in the numerator nor the denominator. Otherwise %BOP could exceed 100.",
    payload: chart({
      "16": { perio: { pd: { MB: 4 }, gm: {}, bop: ["MB", "DB", "B", "L"], sup: [] } },
    }),
  },
  {
    id: "reduction-max-furcation-is-whole-mouth",
    why: "maxFurcation is the highest grade anywhere in the mouth, over every entrance key, and stays null when nothing is graded. It is a stage escalator, so a null and a 0 are not the same thing.",
    payload: chart({
      "16": { furcation: { mesial: 2 } },
      "36": { furcation: { buccal: 3, lingual: 1 } },
    }),
  },
  {
    id: "reduction-case-defaults-when-the-block-is-absent",
    why: "With no case block at all, every meta field defaults: the three numbers to null and the two enums to \"unknown\". A 0 would be a charted zero and change the grade.",
    payload: chart({ "16": { perio: { pd: { MB: 5 }, gm: {}, bop: [], sup: [] } } }),
  },
  {
    id: "reduction-case-block-read-verbatim",
    why: "A charted case block is read field for field into the meta input — this is the same block `perio-staged` carries in the FHIR conformance fixture.",
    payload: chart(
      { "16": { perio: { pd: { MB: 5 }, gm: {}, bop: [], sup: [] } } },
      {
        age: 52, smokingStatus: "current", cigarettesPerDay: 15,
        diabetesStatus: "present", hba1c: 7.8, toothLossPerio: 3, maxRblPercent: 55,
      },
    ),
  },
  {
    id: "reduction-foreign-enum-falls-back-to-unknown",
    why: "A smoking or diabetes status the engine does not recognise reduces to \"unknown\" rather than being passed through or rejected — a chart from a newer engine must still stage.",
    payload: chart(
      { "16": { perio: { pd: { MB: 5 }, gm: {}, bop: [], sup: [] } } },
      { smokingStatus: "vaping", diabetesStatus: "prediabetes" },
    ),
  },
  {
    id: "reduction-unknown-site-keys-ignored",
    why: "A site key outside the six is not charted: it contributes to no maximum and to no %BOP denominator.",
    payload: chart({
      "16": { perio: { pd: { MB: 4, OB: 9 }, gm: {}, bop: [], sup: [] } },
    }),
  },
  {
    id: "reduction-non-fdi-tooth-key-ignored",
    why: "The reduction walks the 32 FDI positions, so a payload key outside them contributes nothing — the same rule the importer follows for the round-trip fixture's synthetic \"50\" key.",
    payload: chart({
      "16": { perio: { pd: { MB: 5 }, gm: {}, bop: [], sup: [] } },
      "50": { perio: { pd: { MB: 9 }, gm: {}, bop: ["MB"], sup: [] } },
    }),
  },
];

/**
 * Build the published conformance vectors.
 *
 * Case order is the authored order — grouped by the function each case pins —
 * because a reader working through the file is reading the rules, not looking a
 * case up by id. Deterministic either way: `AUTHORED` is a static array.
 */
export function buildPerioVectors(): PerioVectors {
  return {
    vectorsVersion: PERIO_VECTORS_VERSION,
    notice:
      "GENERATED from src/perioClassification.ts and src/fhir/toFhirPerio.ts by `npm run spec:perio-vectors` — do not edit by hand; " +
      "src/__tests__/spec-perio-vectors.test.ts fails if any published expectation stops matching the live derivation. " +
      "Each `input` is complete: feed it verbatim, compare against `expected`, and report failures by `id`. " +
      "`reduction.cases` publishes the step BEFORE the derivation: a complete chart payload and the derivation input it reduces to. " +
      "Hold your reduction to those, then feed its output to the rules `cases` publishes — getting every rule right on the wrong numbers stages the wrong mouth.",
    axes: {
      diagnosis: PERIO_DIAGNOSES,
      stage: PERIO_STAGES,
      grade: PERIO_GRADES,
      extent: PERIO_EXTENTS,
    },
    reduction: {
      sites: PERIO_SITES,
      interdentalSites: INTERDENTAL_SITES,
      buccalOralSites: BUCCAL_ORAL_SITES,
      teethInOrder: ALL_TEETH_FDI,
      presentSelections: {
        note:
          "A tooth counts as PRESENT for staging unless its toothSelection is one of `absent`. An extraction socket and an unerupted tooth under the gum therefore count as present, mirroring the on-screen classification. A missing or malformed toothSelection reads as present.",
        absent: ["none", "implant"],
      },
      cases: AUTHORED_REDUCTIONS.map(c => ({
        id: c.id,
        why: c.why,
        payload: c.payload,
        expected: buildDerivationInputFromPayload(c.payload as never),
      })),
    },
    cases: AUTHORED.map(c => ({
      id: c.id,
      why: c.why,
      input: c.input,
      expected: derivePerioClassification(c.input),
    })),
  };
}
