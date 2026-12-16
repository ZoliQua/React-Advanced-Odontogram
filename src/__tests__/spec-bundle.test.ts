// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

// The release bundle (`odontogram-spec-<version>.tar.gz`) — what goes in it.
//
// Each artifact it carries is already guarded by its own suite; this one guards
// the ASSEMBLY, which has its own ways to go wrong and no other test:
//
// - Quietly short. A ValueSet or a geometry file left out makes an incomplete
//   contract that looks complete, and the consumer discovers it months later.
// - Quietly wide. The bundle is a published surface; a file that leaks into it
//   is something a stranger may start depending on.
// - Quietly stale. The version on the tin has to be the engine's, and the
//   contract versions inside it have to be the ones the engine actually ships.
//
// The tarball itself is not tested: `tar` is not ours to verify, and
// `collectBundleFiles()` is the whole of the decision-making.
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { collectBundleFiles, ROOT } from "../../tools/spec-bundle.mjs";
import { PAYLOAD_VERSION } from "../state/payload";

const { files, manifest, dirName } = collectBundleFiles();
const paths = files.map((f) => f.path);
const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));

/** The only top-level names a consumer should ever find in the archive. */
const ALLOWED_ROOTS = [
  "LICENSE",
  "MANIFEST.json",
  "README.md",
  "axes.json",
  "payload.schema.json",
  "perio-classification-vectors.json",
  "dx-diagnoses.json",
  "anatomy.json",
  "render.json",
  "conformance",
  "geometry",
  "terminology",
];

describe("spec bundle — it carries the whole contract", () => {
  it("is named and versioned after the engine release", () => {
    expect(dirName).toBe(`odontogram-spec-${pkg.version}`);
    expect(manifest.specVersion).toBe(pkg.version);
    expect(manifest.engine.version).toBe(pkg.version);
    expect(manifest.engine.package).toBe(pkg.name);
  });

  it("carries every `spec/` artifact, geometry included", () => {
    expect(paths).toContain("axes.json");
    expect(paths).toContain("payload.schema.json");
    expect(paths).toContain("perio-classification-vectors.json");
    const onDisk = readdirSync(path.join(ROOT, "spec/geometry")).filter((f) => f.endsWith(".json")).sort();
    expect(paths.filter((p) => p.startsWith("geometry/")).sort()).toEqual(onDisk.map((f) => `geometry/${f}`));
    expect(onDisk.length).toBe(41); // 40 templates + index.json
  });

  it("carries every FHIR terminology file, `.index.json` included", () => {
    // `.index.json` is part of the FHIR package format, and it is a dotfile — the
    // kind of thing a glob silently drops and nobody notices until a FHIR
    // tooling import fails.
    const onDisk = readdirSync(path.join(ROOT, "fhir")).filter((f) => f.endsWith(".json")).sort();
    expect(onDisk).toContain(".index.json");
    expect(paths.filter((p) => p.startsWith("terminology/")).sort()).toEqual(
      onDisk.map((f) => `terminology/${f}`),
    );
  });

  it("carries the two cross-implementation goldens and NOT the engine-internal ones", () => {
    // Deliberate: `api-surface-golden.json`, `shell-dom-golden.html` and
    // `svg-fingerprints.json` pin this implementation's TypeScript exports,
    // React DOM and SVG attributes. Publishing them would invite a second
    // implementation to conform to things that are not the contract.
    expect(paths.filter((p) => p.startsWith("conformance/")).sort()).toEqual([
      "conformance/fhir-golden.json",
      "conformance/roundtrip-golden.json",
    ]);
    const parity = readdirSync(path.join(ROOT, "src/__tests__/parity"));
    expect(parity).toContain("api-surface-golden.json");
    expect(paths.some((p) => p.includes("api-surface"))).toBe(false);
    expect(paths.some((p) => p.includes("shell-dom"))).toBe(false);
    expect(paths.some((p) => p.includes("svg-fingerprints"))).toBe(false);
  });

  it("carries a licence, a manifest and a readme, and nothing outside them", () => {
    expect(paths).toContain("LICENSE");
    expect(paths).toContain("MANIFEST.json");
    expect(paths).toContain("README.md");
    const roots = [...new Set(paths.map((p) => p.split("/")[0]))].sort();
    expect(roots).toEqual([...ALLOWED_ROOTS].sort());
    expect(paths.some((p) => p.endsWith(".ts") || p.endsWith(".tsx") || p.endsWith(".py"))).toBe(false);
  });
});

describe("spec bundle — the manifest describes it truthfully", () => {
  it("digests every file except itself and the readme", () => {
    const digested = new Set(manifest.files.map((f) => f.path));
    expect([...digested].sort()).toEqual(paths.filter((p) => p !== "MANIFEST.json" && p !== "README.md").sort());
    for (const entry of manifest.files) {
      const file = files.find((f) => f.path === entry.path)!;
      expect(entry.bytes, entry.path).toBe(file.bytes.length);
      expect(createHash("sha256").update(file.bytes).digest("hex"), entry.path).toBe(entry.sha256);
    }
  });

  it("states the contract versions the engine actually ships", () => {
    expect(manifest.contract.payloadVersion).toBe(PAYLOAD_VERSION);
    const axes = JSON.parse(readFileSync(path.join(ROOT, "spec/axes.json"), "utf8"));
    const geometry = JSON.parse(readFileSync(path.join(ROOT, "spec/geometry/index.json"), "utf8"));
    const fhir = JSON.parse(readFileSync(path.join(ROOT, "fhir/package.json"), "utf8"));
    expect(manifest.contract.axisSpecVersion).toBe(axes.specVersion);
    expect(manifest.contract.geometryVersion).toBe(geometry.geometryVersion);
    expect(manifest.contract.fhirVersion).toBe(fhir.fhirVersions[0]);
    expect(manifest.contract.fhirCanonical).toBe(fhir.canonical);
    expect(manifest.contract.localSystem).toBe(axes.localSystem);
  });

  it("counts what it actually holds", () => {
    expect(manifest.counts.geometryTemplates).toBe(paths.filter((p) => p.startsWith("geometry/")).length - 1);
    expect(manifest.counts.terminology).toBe(paths.filter((p) => p.startsWith("terminology/")).length);
    expect(manifest.counts.conformance).toBe(paths.filter((p) => p.startsWith("conformance/")).length);
    const axes = JSON.parse(readFileSync(path.join(ROOT, "spec/axes.json"), "utf8"));
    expect(manifest.counts.axes).toBe(axes.axes.length);
  });

  it("records no build timestamp, so the same commit yields the same bundle", () => {
    const json = JSON.stringify(manifest);
    expect(json).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(collectBundleFiles().manifest).toEqual(manifest);
  });
});

describe("spec bundle — a missing artifact stops the build", () => {
  it("throws rather than shipping an incomplete contract", () => {
    const root = mkdtempSync(path.join(tmpdir(), "spec-bundle-"));
    mkdirSync(path.join(root, "spec/geometry"), { recursive: true });
    mkdirSync(path.join(root, "fhir"), { recursive: true });
    writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "x", version: "0.0.0" }));
    writeFileSync(path.join(root, "spec/axes.json"), JSON.stringify({ specVersion: "1", payloadVersion: "1", localSystem: "u", axes: [] }));
    writeFileSync(path.join(root, "spec/geometry/index.json"), JSON.stringify({ geometryVersion: "1", templateCount: 0 }));
    writeFileSync(path.join(root, "spec/anatomy.json"), JSON.stringify({ specVersion: "1" }));
    writeFileSync(path.join(root, "spec/render.json"), JSON.stringify({ specVersion: "1" }));
    writeFileSync(path.join(root, "fhir/package.json"), JSON.stringify({ fhirVersions: ["4.0.1"], canonical: "c" }));
    expect(() => collectBundleFiles(root)).toThrow(/payload\.schema\.json is missing/);
  });
});
