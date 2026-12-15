// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { assignEntryIdentities } from "../../fhir/primitives";
import { fileURLToPath } from "node:url";
import { payloadCases } from "../../__tests__/parity/matrix";
import { buildFhirBundleFromRegistry } from "../fhir";
import { FIELD_MAPPINGS } from "../../fhir/fieldMappings";

const here = import.meta.url;
const golden = JSON.parse(readFileSync(fileURLToPath(new URL("../../__tests__/parity/fhir-golden.json", here)), "utf8"));

// Strip what only the FULL builder adds on top of the registry path. The golden
// is captured from the full builder, so the registry builder is compared against
// golden-minus-those:
//
//  - `Condition` — the bespoke perio K05 / dental K02 / case Conditions.
//  - `CodeSystem` — `appendCodeSystem` (issue #23 follow-up).
//  - `ServiceRequest` — the plan chart (`appendPlanServiceRequests`, DX-11).
//  - The periodontal-panel Observations (id ending in the LOINC panel code) and
//    the case-evidence Observations (id prefixed `odontogram-perio-`), both from
//    the bespoke perio path.
//
// Identification is by resource id, because coding system does not separate the
// two paths: the case-evidence Observations carry the engine's OWN local code
// (`diabetes-status`), not a LOINC one. The registry path ids every finding
// `odontogram-observation-<tooth>-<axis finding code>`, and the test below
// asserts the filter never drops one of those — which is the hazard, since a
// filter that quietly removed a per-axis finding would make this comparison
// pass while the registry path had stopped emitting it.
//
// Until the `perio`/`perio-staged`/`plan` fixtures were added, no case
// contained any of the above except a Condition and the CodeSystem, and the
// filter did not need the rest.
const PERIO_PANEL_ID_SUFFIX = "-74029-0";
const PERIO_CASE_ID_PREFIX = "odontogram-perio-";
type GoldenEntry = { resource?: { resourceType?: string; id?: string } };
const isFullBuilderOnly = (entry: GoldenEntry) => {
  const type = entry.resource?.resourceType;
  if (type === "Condition" || type === "CodeSystem" || type === "ServiceRequest") return true;
  const id = entry.resource?.id ?? "";
  return type === "Observation" && (id.endsWith(PERIO_PANEL_ID_SUFFIX) || id.startsWith(PERIO_CASE_ID_PREFIX));
};
const registryEntriesOnly = (bundle: { entry?: GoldenEntry[] }) => ({
  ...bundle,
  entry: (bundle.entry ?? []).filter((e) => !isFullBuilderOnly(e)),
});

describe("registry-driven toFhir matches the pre-rewrite engine", () => {
  it("equals the frozen FHIR golden", () => {
    payloadCases().forEach((p, i) =>
      expect((() => { const b = buildFhirBundleFromRegistry(p.payload); assignEntryIdentities(b); return b; })(), p.name).toEqual(registryEntriesOnly(golden[i].bundle)));
  });
  it("the filter never drops a per-axis finding", () => {
    // A filter that quietly removed one would make the comparison above pass
    // while the registry path had stopped emitting that axis entirely.
    const findingCodes = new Set(FIELD_MAPPINGS.map((m) => m.findingCode));
    for (const [i, p] of payloadCases().entries()) {
      const dropped = ((golden[i].bundle.entry ?? []) as GoldenEntry[]).filter(isFullBuilderOnly);
      for (const entry of dropped) {
        const id = entry.resource?.id ?? "";
        const tail = id.replace(/^odontogram-observation-\d+-/, "");
        expect(findingCodes.has(tail), `${p.name}: ${id}`).toBe(false);
      }
    }
  });
  it("matches frozen snapshots for note / customStates / custom subject (branches outside the matrix)", () => {
    const noteP = { teeth: { "11": { note: "chipped mesial" } } };
    const customP = { teeth: { "11": { customStates: { pluginA: "x", pluginB: 3, pluginC: true } } } };
    // `crownMaterial` is no longer a live FHIR-mapped field (SP3a core swap) —
    // restorationType/restorationMaterial are its replacement axes. Authored
    // directly with the new-model equivalent of the old "metal" (now
    // metal-ceramic) crown, so this still exercises a real restoration
    // finding through the custom-subject option.
    const subjP = { teeth: { "11": { restorationType: "crown", restorationMaterial: "metal-ceramic" } } };
    const opts = { subject: "Patient/xyz" };
    expect(buildFhirBundleFromRegistry(noteP as any)).toMatchInlineSnapshot(`
      {
        "entry": [
          {
            "fullUrl": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/Patient/odontogram-subject",
            "resource": {
              "id": "odontogram-subject",
              "resourceType": "Patient",
            },
          },
          {
            "resource": {
              "bodySite": {
                "coding": [
                  {
                    "code": "11",
                    "system": "urn:iso:std:iso:3950",
                  },
                ],
                "text": "Tooth 11",
              },
              "category": [
                {
                  "coding": [
                    {
                      "code": "exam",
                      "display": "Exam",
                      "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                    },
                  ],
                },
              ],
              "code": {
                "coding": [
                  {
                    "code": "tooth-note",
                    "display": "Tooth note",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Tooth note",
              },
              "note": [
                {
                  "text": "chipped mesial",
                },
              ],
              "resourceType": "Observation",
              "status": "final",
              "subject": {
                "reference": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/Patient/odontogram-subject",
              },
            },
          },
        ],
        "resourceType": "Bundle",
        "type": "collection",
      }
    `);
    expect(buildFhirBundleFromRegistry(customP as any)).toMatchInlineSnapshot(`
      {
        "entry": [
          {
            "fullUrl": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/Patient/odontogram-subject",
            "resource": {
              "id": "odontogram-subject",
              "resourceType": "Patient",
            },
          },
          {
            "resource": {
              "bodySite": {
                "coding": [
                  {
                    "code": "11",
                    "system": "urn:iso:std:iso:3950",
                  },
                ],
                "text": "Tooth 11",
              },
              "category": [
                {
                  "coding": [
                    {
                      "code": "exam",
                      "display": "Exam",
                      "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                    },
                  ],
                },
              ],
              "code": {
                "coding": [
                  {
                    "code": "custom-state:pluginA",
                    "display": "Custom state: pluginA",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Custom state: pluginA",
              },
              "resourceType": "Observation",
              "status": "final",
              "subject": {
                "reference": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/Patient/odontogram-subject",
              },
              "valueString": "x",
            },
          },
          {
            "resource": {
              "bodySite": {
                "coding": [
                  {
                    "code": "11",
                    "system": "urn:iso:std:iso:3950",
                  },
                ],
                "text": "Tooth 11",
              },
              "category": [
                {
                  "coding": [
                    {
                      "code": "exam",
                      "display": "Exam",
                      "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                    },
                  ],
                },
              ],
              "code": {
                "coding": [
                  {
                    "code": "custom-state:pluginB",
                    "display": "Custom state: pluginB",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Custom state: pluginB",
              },
              "resourceType": "Observation",
              "status": "final",
              "subject": {
                "reference": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/Patient/odontogram-subject",
              },
              "valueQuantity": {
                "value": 3,
              },
            },
          },
          {
            "resource": {
              "bodySite": {
                "coding": [
                  {
                    "code": "11",
                    "system": "urn:iso:std:iso:3950",
                  },
                ],
                "text": "Tooth 11",
              },
              "category": [
                {
                  "coding": [
                    {
                      "code": "exam",
                      "display": "Exam",
                      "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                    },
                  ],
                },
              ],
              "code": {
                "coding": [
                  {
                    "code": "custom-state:pluginC",
                    "display": "Custom state: pluginC",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Custom state: pluginC",
              },
              "resourceType": "Observation",
              "status": "final",
              "subject": {
                "reference": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/Patient/odontogram-subject",
              },
              "valueBoolean": true,
            },
          },
        ],
        "resourceType": "Bundle",
        "type": "collection",
      }
    `);
    expect(buildFhirBundleFromRegistry(subjP as any, opts)).toMatchInlineSnapshot(`
      {
        "entry": [
          {
            "resource": {
              "bodySite": {
                "coding": [
                  {
                    "code": "11",
                    "system": "urn:iso:std:iso:3950",
                  },
                ],
                "text": "Tooth 11",
              },
              "category": [
                {
                  "coding": [
                    {
                      "code": "exam",
                      "display": "Exam",
                      "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                    },
                  ],
                },
              ],
              "code": {
                "coding": [
                  {
                    "code": "restoration-type",
                    "display": "Restoration type",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Restoration type",
              },
              "resourceType": "Observation",
              "status": "final",
              "subject": {
                "reference": "Patient/xyz",
              },
              "valueCodeableConcept": {
                "coding": [
                  {
                    "code": "crown",
                    "display": "Crown",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Crown",
              },
            },
          },
          {
            "resource": {
              "bodySite": {
                "coding": [
                  {
                    "code": "11",
                    "system": "urn:iso:std:iso:3950",
                  },
                ],
                "text": "Tooth 11",
              },
              "category": [
                {
                  "coding": [
                    {
                      "code": "exam",
                      "display": "Exam",
                      "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                    },
                  ],
                },
              ],
              "code": {
                "coding": [
                  {
                    "code": "restoration-material",
                    "display": "Restoration material",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Restoration material",
              },
              "resourceType": "Observation",
              "status": "final",
              "subject": {
                "reference": "Patient/xyz",
              },
              "valueCodeableConcept": {
                "coding": [
                  {
                    "code": "metal-ceramic",
                    "display": "Metal-ceramic (PFM)",
                    "system": "https://github.com/ZoliQua/React-Advanced-Odontogram/fhir/CodeSystem/odontogram",
                  },
                ],
                "text": "Metal-ceramic (PFM)",
              },
            },
          },
        ],
        "resourceType": "Bundle",
        "type": "collection",
      }
    `);
  });
});
