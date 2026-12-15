// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

// The published payload JSON Schema (`spec/payload.schema.json`) — freshness,
// well-formedness, and the two directions that make a schema worth publishing:
// it ACCEPTS what the engine writes, and it REJECTS what the engine never
// writes.
//
// Freshness is the contract the FHIR artifacts and `spec/axes.json` already
// use: `SPEC_PAYLOAD_WRITE=1` (i.e. `npm run spec:payload`) rewrites the file,
// and a plain run FAILS when what is on disk differs from what the generator
// produces.
//
// Well-formedness is checked by compiling the schema with `ajv` in STRICT mode
// — the thing a hand-rolled checker could not give. Strict mode rejects unknown
// keywords, unresolvable `$ref`s, type/keyword mismatches and ignored
// constraints, so a schema that silently validates nothing cannot pass here.
//
// Acceptance is asserted against REAL exports (`getStatusChart()` /
// `getPlanChart()`), never against a hand-written document — a schema proven
// only against a fixture written to match it proves nothing.
//
// Rejection is asserted field by field, because every `enum`, bound and
// `additionalProperties: false` in the schema is a claim that can be silently
// wrong in the permissive direction. A schema is only as good as what it turns
// down.
import { describe, it, expect, beforeEach } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import Ajv2020, { type ValidateFunction } from "ajv/dist/2020";
import { buildPayloadSchema, FDI_TOOTH_KEY_PATTERN, SCHEMA_ID, type JsonSchema } from "../spec/payloadSchema";
import { AXES } from "../registry/axes";
import { PAYLOAD_VERSION, serializeState, defaultState, PERIO_SITES } from "../state/payload";
import { ALL_TEETH } from "../anatomy/profiles";
import {
  __resetChartStateForTest, __setToothStateForTest,
  getStatusChart, getPlanChart, setChartMode,
} from "../odontogram";
import {
  setCaseAge, setSmokingStatus, setCigarettesPerDay, setDiabetesStatus, setHba1c,
  setToothLossPerio, setMaxRblPercent, setStageOverride, setGradeOverride,
  setPatientName, setPatientDob, setExamDate, setCaseCondition,
} from "../state/caseMeta";
import roundtripGolden from "./parity/roundtrip-golden.json";

const FILE = path.resolve(__dirname, "../../spec/payload.schema.json");
const schema = buildPayloadSchema();

const ajv = new Ajv2020({ strict: true, allErrors: true });
const validate = ajv.compile(schema);
// The per-tooth record on its own, for inputs that are not whole documents.
const validateTooth = ajv.compile({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  ...(schema.$defs as Record<string, JsonSchema>).tooth,
});

/** Validate and, on failure, surface ajv's own message — an assertion that
 *  only says `false` makes a schema bug take an hour to find. */
function why(v: ValidateFunction, doc: unknown): string {
  return v(doc) ? "" : ajv.errorsText(v.errors, { separator: "\n" });
}

/** A tooth raw payload touching every axis group, for the acceptance tests. */
function richTooth(): Record<string, unknown> {
  return {
    toothSelection: "tooth-base",
    toothSubstrate: "crownprep",
    restorationType: "crown",
    restorationMaterial: "metal-ceramic",
    crownLeakage: true,
    endo: "endo-metal-pin",
    apicalDx: "chronic-apical-abscess",
    periapicalType: "granuloma",
    resorptionType: "internal",
    mods: ["parodontal"],
    caries: ["caries-mesial", "caries-occlusal"],
    cariesSeverity: { mesial: 6, occlusal: 3 },
    cariesActiveDepth: 4,
    radiographicDepth: { mesial: "D3", occlusal: "E2" },
    fillingMaterial: "composite",
    fillingSurfaces: ["distal"],
    fillingSurfaceMaterials: { distal: "composite" },
    fillingDefect: { distal: "fracture" },
    rootCaries: "active-cavitated",
    wearEdge: "attrition",
    wearCervical: "abfraction",
    discoloration: "tetracycline",
    orthoAppliance: "bracket",
    orthoDrift: "mesial",
    orthoVertical: "intrusion",
    orthoRotation: true,
    mobility: "m2",
    calculus: true,
    fissureSealing: true,
    contactMesial: true,
    extractionPlan: true,
    note: "re-evaluate in 3 months",
    dxOverrides: { caries: "add" },
    perio: {
      pd: { MB: 7, B: 4, DB: 9, ML: 5 },
      gm: { MB: 2, B: -1, DB: 3 },
      bop: ["MB", "DB"],
      sup: ["DB"],
    },
    furcation: { mesial: 2, distal: 4 },
    plaque: ["mesial", "buccal"],
    pi: { mesial: 2, buccal: 3 },
    gi: { mesial: 1 },
    kg: 2,
    cejVisibility: "detectable",
    rootConcavity: "deep",
    gingivalThickness: "thin",
    millerClass: "iii",
  };
}

/** A fully-populated state object — EVERY serialized key present, including the
 *  15 the engine omits when nothing is charted. Built for `serializeState`
 *  directly rather than through `hydrateState`, because `customStates` is
 *  filtered to registered plugin ids on hydrate and would otherwise be dropped,
 *  leaving the one key the drift guard below most needs to see. */
function maximalState(): Record<string, unknown> {
  const s = defaultState() as Record<string, unknown>;
  const raw = richTooth();
  Object.assign(s, {
    ...raw,
    mods: new Set(raw.mods as string[]),
    caries: new Set(raw.caries as string[]),
    cariesSeverity: new Map(Object.entries(raw.cariesSeverity as object)),
    fillingSurfaces: new Set(raw.fillingSurfaces as string[]),
    fillingSurfaceMaterials: new Map(Object.entries(raw.fillingSurfaceMaterials as object)),
    radiographicDepth: new Map(Object.entries(raw.radiographicDepth as object)),
    fillingDefect: new Map(Object.entries(raw.fillingDefect as object)),
    dxOverrides: new Map(Object.entries(raw.dxOverrides as object)),
    perio: {
      pd: new Map(Object.entries((raw.perio as { pd: object }).pd)),
      gm: new Map(Object.entries((raw.perio as { gm: object }).gm)),
      bop: new Set((raw.perio as { bop: string[] }).bop),
      sup: new Set((raw.perio as { sup: string[] }).sup),
    },
    furcation: new Map(Object.entries(raw.furcation as object)),
    plaque: new Set(raw.plaque as string[]),
    pi: new Map(Object.entries(raw.pi as object)),
    gi: new Map(Object.entries(raw.gi as object)),
    mpi: new Map([["buccal", 1]]),
    mbi: new Map([["lingual", 2]]),
    customStates: { "some-plugin": { anything: true } },
  });
  return s;
}

describe("published payload schema — spec/payload.schema.json stays in step", () => {
  it("matches the generator (run `npm run spec:payload` to refresh)", () => {
    const generated = JSON.parse(JSON.stringify(schema));
    if (process.env.SPEC_PAYLOAD_WRITE) {
      mkdirSync(path.dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify(generated, null, 2) + "\n", "utf8");
    }
    expect(existsSync(FILE), `missing ${FILE} — run: npm run spec:payload`).toBe(true);
    expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(generated);
  });

  it("is a well-formed 2020-12 schema under ajv strict mode", () => {
    // `ajv.compile` in the module header already threw if it were not; this
    // states the claim where a reader looks for it, and pins the dialect and
    // identity a consumer resolves `$ref`s against.
    expect(typeof validate).toBe("function");
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.$id).toBe(SCHEMA_ID);
  });

  it("declares the payload version the engine actually writes", () => {
    const version = (schema.properties as Record<string, JsonSchema>).version;
    expect(version.description).toContain(`"${PAYLOAD_VERSION}"`);
    expect(new RegExp(version.pattern as string).test(PAYLOAD_VERSION)).toBe(true);
    // The version is NOT a `const`: the engine imports every payload from 1.4
    // up, and a reader that equality-checks it would reject documents the
    // engine reads fine. See PAYLOAD_VERSION's own doc comment.
    expect(version).not.toHaveProperty("const");
  });

  it("says it is generated, and says it describes the writer rather than the reader", () => {
    expect(schema.$comment).toContain("npm run spec:payload");
    expect(schema.$comment).toMatch(/do not edit by hand/i);
    expect(schema.$comment).toMatch(/producer contract/i);
  });
});

describe("published payload schema — it describes the real document", () => {
  it("lists exactly the keys a serialized tooth carries, in the same order", () => {
    // THE drift guard. A field added to `serializeState` and forgotten in the
    // schema fails here, by name, instead of silently shipping a contract that
    // omits it.
    const tooth = (schema.$defs as Record<string, JsonSchema>).tooth;
    const declared = Object.keys(tooth.properties as object);
    expect(declared).toEqual(Object.keys(serializeState(maximalState())));
  });

  it("covers every key a blank tooth carries", () => {
    const tooth = (schema.$defs as Record<string, JsonSchema>).tooth;
    const declared = new Set(Object.keys(tooth.properties as object));
    const blank = Object.keys(serializeState(defaultState()));
    expect(blank.filter((k) => !declared.has(k))).toEqual([]);
    // The blank record is the unconditional subset: 46 of the 61 keys.
    expect(blank.length).toBeLessThan(declared.size);
  });

  it("gives every enum/set axis the registry's own values", () => {
    const tooth = (schema.$defs as Record<string, JsonSchema>).tooth;
    const props = tooth.properties as Record<string, JsonSchema>;
    let checked = 0;
    for (const ax of AXES) {
      const prop = props[ax.field];
      expect(prop, `axis field "${ax.field}" missing from the schema`).toBeDefined();
      const ids = (ax.values ?? []).map((v) => v.id);
      if (ax.kind === "enum" || ax.kind === "restoration") {
        expect(prop.enum, ax.field).toEqual(ids);
        checked++;
      } else if (ax.kind === "set") {
        expect((prop.items as JsonSchema).enum, ax.field).toEqual(ids);
        checked++;
      } else {
        expect(prop.type, ax.field).toBe("boolean");
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("accepts every FDI tooth number the engine charts, and nothing else", () => {
    const re = new RegExp(FDI_TOOTH_KEY_PATTERN);
    for (const toothNo of ALL_TEETH) expect(re.test(String(toothNo)), String(toothNo)).toBe(true);
    // Non-FDI keys the pattern must turn down: no quadrant 5-8 (deciduous
    // numbering is never used as a key — a milk tooth is charted as a
    // `toothSelection` on its permanent position), no position 9/0, nothing
    // that is not exactly two digits.
    for (const bad of ["51", "19", "10", "09", "1", "111", "4a", "", " 11"]) {
      expect(re.test(bad), bad).toBe(false);
    }
    expect(ALL_TEETH.length).toBe(32);
  });

  it("names the six probing sites the engine charts", () => {
    const tooth = (schema.$defs as Record<string, JsonSchema>).tooth;
    const perio = (tooth.properties as Record<string, JsonSchema>).perio;
    const pd = (perio.properties as Record<string, JsonSchema>).pd;
    expect(Object.keys(pd.properties as object)).toEqual([...PERIO_SITES]);
  });
});

describe("published payload schema — it accepts what the engine writes", () => {
  beforeEach(() => {
    __resetChartStateForTest();
    setChartMode("status");
  });

  it("validates a blank chart's export", () => {
    const payload = getStatusChart();
    expect(why(validate, payload)).toBe("");
    // Not a vacuous pass: the document really is the full 32-tooth export.
    expect(Object.keys(payload.teeth).length).toBe(32);
  });

  it("validates an export charted across every axis group", () => {
    __setToothStateForTest(16, richTooth(), PAYLOAD_VERSION);
    __setToothStateForTest(11, { toothSelection: "implant", periImplant: "peri-implantitis-severe", mpi: { buccal: 3 }, mbi: { mesial: 2 } }, PAYLOAD_VERSION);
    __setToothStateForTest(24, { toothSelection: "none", missingClosed: true }, PAYLOAD_VERSION);
    __setToothStateForTest(38, { toothSelection: "no-tooth-after-extraction", extractionWound: true }, PAYLOAD_VERSION);
    __setToothStateForTest(41, { toothSelection: "milktooth", pulpDx: "irreversible-pulpitis", pulpLatin: "pulpitis-chronica-clausa" }, PAYLOAD_VERSION);
    const payload = getStatusChart();
    expect(why(validate, payload)).toBe("");
    expect(payload.teeth[16].perio.pd.DB).toBe(9);
    expect(payload.teeth[11].periImplant).toBe("peri-implantitis-severe");
  });

  it("validates an export carrying the case block", () => {
    setCaseAge(54);
    setSmokingStatus("current");
    setCigarettesPerDay(20);
    setDiabetesStatus("present");
    setHba1c(7.4);
    setToothLossPerio(5);
    setMaxRblPercent(62);
    setStageOverride("IV");
    setGradeOverride("C");
    setPatientName("Teszt Elek");
    setPatientDob("1971-03-04");
    setExamDate("2026-12-13");
    setCaseCondition("tmjDisorder", "bilateral");
    const payload = getStatusChart();
    expect(why(validate, payload)).toBe("");
    expect(payload.case.hba1c).toBe(7.4);
    expect(payload.case.caseConditions.tmjDisorder).toBe("bilateral");
  });

  it("validates an export carrying a diverged plan chart", () => {
    __setToothStateForTest(16, { toothSelection: "tooth-base", caries: ["caries-occlusal"] }, PAYLOAD_VERSION);
    setChartMode("plan");
    __setToothStateForTest(16, { toothSelection: "tooth-base", restorationType: "crown", restorationMaterial: "zircon" }, PAYLOAD_VERSION);
    const payload = getStatusChart();
    expect(payload.plan, "the plan must have diverged for this test to mean anything").toBeDefined();
    expect(why(validate, payload)).toBe("");
  });

  it("validates the plan chart's own document", () => {
    setChartMode("plan");
    __setToothStateForTest(36, richTooth(), PAYLOAD_VERSION);
    expect(why(validate, getPlanChart())).toBe("");
  });

  it("validates every tooth record a FHIR round-trip produces", () => {
    // These fixtures are frozen output of `parseFhirBundle(buildFhirBundle(…))`
    // — minimal records with only the fields the bundle expressed, which is
    // exactly the "absence is not zero" case the schema has to accept.
    // Validated per RECORD, not per document: `payloadCases()` in the parity
    // matrix keys its sample by counting up from 11, which runs past the FDI
    // range, and one of those keys ("50") carries findings and so survives the
    // round trip. These documents therefore have a tooth key that is not an FDI
    // number — a property of the fixture generator, not of the engine, which
    // only ever keys `ALL_TEETH`. Fixing the generator would mean regenerating
    // the FHIR and round-trip goldens, so it is left as a separate decision.
    let records = 0;
    for (const entry of roundtripGolden as { name: string; parsed: { teeth: Record<string, unknown> } }[]) {
      for (const [toothNo, record] of Object.entries(entry.parsed.teeth)) {
        expect(why(validateTooth, record), `${entry.name}/${toothNo}`).toBe("");
        records++;
      }
    }
    expect(records).toBeGreaterThan(0);
  });
});

describe("published payload schema — it rejects what the engine never writes", () => {
  const base = () => ({ version: PAYLOAD_VERSION, globals: {}, teeth: {} as Record<string, unknown> });
  const withTooth = (record: Record<string, unknown>) => ({ ...base(), teeth: { "16": record } });

  it("rejects a tooth field the engine does not have", () => {
    // The legacy fields are the concrete case: `hydrateState` still migrates
    // them, but they are not part of the 2.x document.
    for (const legacy of ["crownMaterial", "bridgeUnit", "pulpInflam", "rootResorption", "cariesDepths", "secondaryCaries", "bruxismWear"]) {
      expect(validate(withTooth({ [legacy]: "anything" })), legacy).toBe(false);
    }
    expect(validate(withTooth({ toothSelction: "tooth-base" })), "typo").toBe(false);
  });

  it("rejects a value outside an axis's vocabulary", () => {
    expect(validate(withTooth({ toothSelection: "bridge-pontic" }))).toBe(false);
    expect(validate(withTooth({ mobility: "m4" }))).toBe(false);
    expect(validate(withTooth({ caries: ["caries-palatal"] }))).toBe(false);
    expect(validate(withTooth({ rootCaries: true }))).toBe(false);
    expect(validate(withTooth({ fillingSurfaceMaterials: { occlusal: "none" } })), "\"none\" is never stored").toBe(false);
  });

  it("rejects out-of-range clinical numbers", () => {
    const perio = (pd: Record<string, number>, gm: Record<string, number> = {}) =>
      withTooth({ perio: { pd, gm, bop: [], sup: [] } });
    expect(validate(perio({ B: 16 })), "pd above 15mm").toBe(false);
    expect(validate(perio({ B: 0 })), "pd of 0 is not a reading").toBe(false);
    expect(validate(perio({ B: 4.5 })), "pd is probed in whole mm").toBe(false);
    expect(validate(perio({ B: 4 }, { B: 21 })), "gm above +20mm").toBe(false);
    expect(validate(perio({ B: 4 }, { B: -11 })), "gm below -10mm").toBe(false);
    expect(validate(perio({ B: 4 }, { B: -5 })), "a negative gm is a pseudopocket, not an error").toBe(true);
    expect(validate(withTooth({ kg: 16 }))).toBe(false);
    expect(validate(withTooth({ cariesSeverity: { occlusal: 7 } }))).toBe(false);
    expect(validate(withTooth({ cariesActiveDepth: 0 })), "ICDAS 0 is not a stored code").toBe(false);
    expect(validate(withTooth({ furcation: { buccal: 5 } })), "Glickman stops at IV").toBe(false);
    expect(validate(withTooth({ pi: { buccal: 0 } })), "grade 0 is indistinguishable from not charted").toBe(false);
  });

  it("rejects a per-surface or per-site key that is not in the engine's set", () => {
    expect(validate(withTooth({ cariesSeverity: { palatal: 3 } }))).toBe(false);
    expect(validate(withTooth({ radiographicDepth: { subcrown: "E1" } })), "radiographic depth is per the 5 restorable surfaces").toBe(false);
    expect(validate(withTooth({ perio: { pd: { MX: 4 }, gm: {}, bop: [], sup: [] } }))).toBe(false);
    expect(validate(withTooth({ perio: { pd: { B: 4 }, gm: {}, bop: ["XX"], sup: [] } }))).toBe(false);
    expect(validate(withTooth({ plaque: ["occlusal"] })), "the O'Leary index uses 4 surfaces, not 5").toBe(false);
    expect(validate(withTooth({ dxOverrides: { periodontitis: "add" } })), "whole-mouth diagnoses are not authored per tooth").toBe(false);
    expect(validate(withTooth({ dxOverrides: { caries: "maybe" } }))).toBe(false);
  });

  it("requires a perio sub-record to carry the depths, and nothing else", () => {
    // `pd` is what makes a site charted, so a perio record without it says
    // nothing and is refused. The other three are omit-when-empty, like every
    // other graded axis: `serializeState` writes all four together, but
    // `parseFhirBundle` emits only the parts the bundle expressed, and both are
    // chart documents. This test asserted the opposite until a conformance
    // fixture carried a periodontal record and showed that the engine's own
    // published round-trip golden failed its own published schema.
    expect(validate(withTooth({ perio: { pd: { B: 4 } } }))).toBe(true);
    expect(validate(withTooth({ perio: { pd: { B: 4 }, gm: {}, bop: [] } }))).toBe(true);
    expect(validate(withTooth({ perio: { pd: { B: 4 }, gm: { B: 1 }, bop: ["B"], sup: [] } }))).toBe(true);
    // Still refused: no depths at all, and a member that is not a site map.
    expect(validate(withTooth({ perio: { gm: { B: 1 }, bop: ["B"], sup: [] } }))).toBe(false);
    expect(validate(withTooth({ perio: {} }))).toBe(false);
    expect(validate(withTooth({ perio: { pd: { B: 4 }, bop: "B" } }))).toBe(false);
  });

  it("rejects a tooth key that is not an FDI number", () => {
    for (const bad of ["51", "19", "9", "160", "upper-left-6"]) {
      expect(validate({ ...base(), teeth: { [bad]: {} } }), bad).toBe(false);
    }
  });

  it("rejects an unknown top-level or globals key, and a missing required one", () => {
    expect(validate({ ...base(), charts: {} })).toBe(false);
    expect(validate({ ...base(), globals: { wisdomVisible: true, darkMode: true } })).toBe(false);
    expect(validate({ version: PAYLOAD_VERSION, teeth: {} }), "globals is always written").toBe(false);
    expect(validate({ globals: {}, teeth: {} }), "version is always written").toBe(false);
  });

  it("rejects case-block values the setters would not accept", () => {
    const withCase = (c: Record<string, unknown>) => ({ ...base(), case: c });
    expect(validate(withCase({ age: 121 }))).toBe(false);
    expect(validate(withCase({ hba1c: 7.45 })), "HbA1c is stored to one decimal").toBe(false);
    expect(validate(withCase({ hba1c: 2.9 }))).toBe(false);
    expect(validate(withCase({ smokingStatus: "unknown" })), "the default is never written").toBe(false);
    expect(validate(withCase({ stageOverride: "V" }))).toBe(false);
    expect(validate(withCase({ stageOverride: "indeterminate" })), "a derived-only placeholder is not authorable").toBe(false);
    expect(validate(withCase({ examDate: "2026-12-13T10:00:00Z" })), "exam date is a plain ISO date").toBe(false);
    expect(validate(withCase({ patientName: "" })), "an empty name is cleared, not stored").toBe(false);
    expect(validate(withCase({ caseConditions: { notAKey: "left" } }))).toBe(false);
    expect(validate(withCase({ toothLossPerio: 33 })), "there are 32 permanent teeth").toBe(false);
  });

  it("leaves plugin state open, and only plugin state", () => {
    // `customStates` is the one object the engine does not define the inside of.
    expect(why(validate, withTooth({ customStates: { "my-plugin": { whatever: [1, "two", null] } } }))).toBe("");
    expect(validate(withTooth({ note: 42 })), "a note is text").toBe(false);
  });
});
