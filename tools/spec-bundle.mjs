// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

/**
 * Assemble `odontogram-spec-<version>.tar.gz` — the whole published contract as
 * one downloadable, pinnable unit.
 *
 * The four artifacts under `spec/`, the FHIR terminology under `fhir/` and two
 * of the parity goldens already exist and are each guarded by their own test.
 * What they lack is a release: a consumer in another language has to know which
 * paths in a git tree matter, fetch them one by one, and has nothing to pin
 * except a commit. A tarball attached to the `v*` release gives them one
 * version number for the whole contract.
 *
 *     node tools/spec-bundle.mjs            # build dist/spec-bundle/ + the tarball
 *     node tools/spec-bundle.mjs --no-tar   # assemble the directory only
 *
 * `collectBundleFiles()` is exported and pure (it reads, it does not write), so
 * `src/__tests__/spec-bundle.test.ts` can assert what the bundle contains
 * without building one.
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The parity goldens worth publishing, and why only these.
 *
 * `roundtrip-golden.json` and `fhir-golden.json` describe the two formats the
 * contract is about — the chart payload and the FHIR bundle — so a second
 * implementation can be held to them, in BOTH directions: `fhir-golden.json`
 * publishes each bundle together with the payload that produced it, so a
 * writer has an input to be held to and not only an output to be compared
 * against. The rest of `src/__tests__/parity/`
 * (`api-surface-golden.json`, `shell-dom-golden.html`, `svg-fingerprints.json`)
 * pins THIS implementation's TypeScript exports, React DOM and SVG attribute
 * output. Those say nothing to an implementation that is not this one, and
 * shipping them would invite someone to try to conform to them.
 */
const CONFORMANCE = ["roundtrip-golden.json", "fhir-golden.json"];

/** The `spec/` artifacts, in the order the bundle's README introduces them. */
const SPEC_FILES = ["axes.json", "payload.schema.json", "perio-classification-vectors.json", "dx-diagnoses.json", "anatomy.json", "render.json"];

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function gitCommit(root) {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    // Not a failure: a bundle built from an exported tree has no git. The
    // manifest records `null` and the README says so, rather than a blank that
    // reads like "unknown version".
    return null;
  }
}

/**
 * Everything the bundle carries, as `{ path, bytes }` with the file contents
 * already read. Throws rather than skipping when an expected artifact is
 * missing — a bundle quietly short one ValueSet is worse than no bundle.
 */
export function collectBundleFiles(root = ROOT) {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const axes = JSON.parse(readFileSync(path.join(root, "spec/axes.json"), "utf8"));
  const geometryIndex = JSON.parse(readFileSync(path.join(root, "spec/geometry/index.json"), "utf8"));
  const anatomy = JSON.parse(readFileSync(path.join(root, "spec/anatomy.json"), "utf8"));
  const render = JSON.parse(readFileSync(path.join(root, "spec/render.json"), "utf8"));
  const fhirPkg = JSON.parse(readFileSync(path.join(root, "fhir/package.json"), "utf8"));

  const files = [];
  const take = (from, as) => {
    const abs = path.join(root, from);
    if (!existsSync(abs)) throw new Error(`spec bundle: ${from} is missing — the bundle would be incomplete`);
    files.push({ path: as, bytes: readFileSync(abs), from });
  };

  for (const name of SPEC_FILES) take(`spec/${name}`, name);

  const geometry = readdirSync(path.join(root, "spec/geometry")).filter((f) => f.endsWith(".json")).sort();
  for (const name of geometry) take(`spec/geometry/${name}`, `geometry/${name}`);

  const terminology = readdirSync(path.join(root, "fhir")).filter((f) => f.endsWith(".json")).sort();
  for (const name of terminology) take(`fhir/${name}`, `terminology/${name}`);

  for (const name of CONFORMANCE) take(`src/__tests__/parity/${name}`, `conformance/${name}`);

  take("LICENSE", "LICENSE");

  const manifest = {
    name: "odontogram-spec",
    specVersion: pkg.version,
    license: "MIT",
    engine: {
      package: pkg.name,
      version: pkg.version,
      repository: "https://github.com/ZoliQua/React-Advanced-Odontogram",
      commit: gitCommit(root),
    },
    contract: {
      axisSpecVersion: axes.specVersion,
      payloadVersion: axes.payloadVersion,
      geometryVersion: geometryIndex.geometryVersion,
      anatomyVersion: anatomy.specVersion,
      renderVersion: render.specVersion,
      fhirVersion: fhirPkg.fhirVersions[0],
      fhirCanonical: fhirPkg.canonical,
      localSystem: axes.localSystem,
    },
    counts: {
      axes: axes.axes.length,
      geometryTemplates: geometryIndex.templateCount,
      terminology: terminology.length,
      conformance: CONFORMANCE.length,
    },
    // No build timestamp, deliberately: it would make two bundles of the same
    // commit differ, which is the churn `spec/axes.json` already avoids by
    // carrying no package version.
    files: files
      .map((f) => ({ path: f.path, bytes: f.bytes.length, sha256: sha256(f.bytes) }))
      .sort((a, b) => (a.path < b.path ? -1 : 1)),
  };

  files.push({
    path: "MANIFEST.json",
    bytes: Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8"),
    from: "(generated)",
  });
  files.push({
    path: "README.md",
    bytes: Buffer.from(bundleReadme(manifest, geometry.length), "utf8"),
    from: "(generated)",
  });

  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { files, manifest, dirName: `odontogram-spec-${pkg.version}` };
}

function bundleReadme(manifest, geometryFiles) {
  const { contract, counts, engine } = manifest;
  return `# odontogram-spec ${manifest.specVersion}

The published clinical contract of [React Advanced Odontogram](${engine.repository}),
as one versioned unit. MIT licensed, the same as the engine.

Built from \`${engine.package}\` ${engine.version}${engine.commit ? ` (commit \`${engine.commit}\`)` : " (built outside a git tree — no commit recorded)"}.

## What is in here

| Path | What it is |
|---|---|
| \`axes.json\` | The clinical-axis vocabulary: ${counts.axes} axes, their value sets, labels and FHIR mappings. Document shape \`${contract.axisSpecVersion}\`. |
| \`payload.schema.json\` | JSON Schema 2020-12 for the chart document the engine writes (payload \`${contract.payloadVersion}\`). |
| \`perio-classification-vectors.json\` | The 2017 AAP/EFP classification in two halves: \`reduction.cases\` maps a whole chart payload to the derivation input, \`cases\` maps that input to staging, grading and extent — one vector per branch of each. |
| \`dx-diagnoses.json\` | The per-tooth diagnosis contract: the ICD-10/SNOMED catalog, the WHO caries refinement, and input/output vectors for the derivation — one per branch. |
| \`geometry/\` | The ${counts.geometryTemplates} measured tooth templates flattened to polygon rings (${geometryFiles} files incl. \`index.json\`). Document shape \`${contract.geometryVersion}\`. |
| \`anatomy.json\` | Which template draws each FDI tooth, and how it is oriented — the map \`geometry/\` deliberately does not carry. Document shape \`${contract.anatomyVersion}\`. |
| \`render.json\` | Which parts of a drawing each finding shows: per-finding rules to compose, and complete vectors to check the composition against. Derived by running the engine's own renderer. Document shape \`${contract.renderVersion}\`. |
| \`terminology/\` | The engine's FHIR R4 CodeSystem and ValueSets (${counts.terminology} files), canonical base \`${contract.fhirCanonical}\`. |
| \`conformance/\` | Golden fixtures a second implementation can be held to, in both directions. |
| \`MANIFEST.json\` | Every file above with its size and sha256. |

## How to use it

Vendor a pinned copy. Do not fetch it at runtime — the point of a version is
that it does not move under you. Verify what you vendored against
\`MANIFEST.json\`; it digests every file in the bundle except itself and this README.

**\`payload.schema.json\` is a PRODUCER contract.** A document the engine
exported validates against it, and a document that validates can be imported.
The converse does not hold: the engine's importer also accepts missing keys,
retired payload-1.x field names and out-of-range numbers, coercing each. A
legacy payload is therefore rejected by this schema on purpose.

**The axis registry's predicates are not published.** \`gated\` and
\`conditional\` record only THAT an axis or option is filtered by tooth or render
context. A gated axis missing from a tooth record may mean "not charted" or "did
not apply to this tooth" — never assume the former.

**Geometry is flattened, paint is not.** Curves became polylines within
\`flattenTolerance\` template units and \`transform\` matrices are baked into the
coordinates, so a consumer needs only a polygon primitive. Colours are published
as the engine's own \`var(--odon-*, #fallback)\` theme tokens, and gradient fills
keep their \`url(#id)\` reference with the gradient under \`paints\`. Fill a
shape's several rings as ONE path under the nonzero rule, or holes stop being
holes; a ring with \`"closed": false\` is a stroke and must not be closed.

## Using the conformance fixtures

Both files are arrays of ${CONFORMANCE.length === 2 ? "the same seven cases" : "cases"}, positionally aligned and
identified by \`name\`. Take them as a matched set:

| Direction | Assertion |
|---|---|
| Writing | \`yourBuildBundle(fhir-golden[i].payload)\` equals \`fhir-golden[i].bundle\` |
| Reading | \`yourParseBundle(fhir-golden[i].bundle)\` equals \`roundtrip-golden[i].parsed\` |

The reading expectation is deliberately NOT the writing input: parsing is
lossy, and the fixtures publish exactly where. Suppuration is exported nowhere,
so it cannot come back. Of the case-level fields only the four with evidence
Observations survive. The plan chart has no import representation at all, so a
payload carrying one parses back without it. And \`parsed.version\` is the
version the importer stamps, not the version the input declared.

## Known defects in the conformance fixtures

\`conformance/roundtrip-golden.json\` contains a tooth key \`"50"\`, which is not
an FDI number: the fixture generator keys its sample by counting up from 11 and
runs past the FDI range. The engine only ever keys real teeth, and its importer
iterates the 32 FDI numbers and ignores anything else — so a conformant reader
must ignore non-FDI keys rather than reject the document. Treat that key as a
test of exactly that, not as part of the contract.

## Reporting

Issues against the contract belong in the engine repository:
${engine.repository}/issues
`;
}

function hasGnuTar() {
  try {
    return /GNU tar/.test(execFileSync("tar", ["--version"], { encoding: "utf8" }));
  } catch {
    return false;
  }
}

function main(argv) {
  const noTar = argv.includes("--no-tar");
  const outArg = argv.indexOf("--out");
  const outDir = outArg >= 0 ? path.resolve(argv[outArg + 1]) : path.join(ROOT, "spec-bundle");

  const { files, manifest, dirName } = collectBundleFiles();
  const stage = path.join(outDir, dirName);
  rmSync(stage, { recursive: true, force: true });
  for (const file of files) {
    const dest = path.join(stage, file.path);
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, file.bytes);
  }
  const total = files.reduce((n, f) => n + f.bytes.length, 0);
  console.log(
    `assembled odontogram-spec ${manifest.specVersion} — ${files.length} files, ` +
      `${(total / 1024 / 1024).toFixed(2)} MiB, payload ${manifest.contract.payloadVersion}, ` +
      `${manifest.counts.geometryTemplates} templates — in ${path.relative(ROOT, stage)}`,
  );

  if (noTar) return 0;

  const tarball = path.join(outDir, `${dirName}.tar.gz`);
  // GNU tar can be made byte-reproducible; bsdtar (macOS) cannot, and saying so
  // is better than letting a maintainer assume two local builds will match.
  const deterministic = hasGnuTar();
  const flags = deterministic
    ? ["--sort=name", "--mtime=UTC 1970-01-01", "--owner=0", "--group=0", "--numeric-owner"]
    : [];
  execFileSync("tar", ["-czf", tarball, ...flags, "-C", outDir, dirName], { stdio: "inherit" });
  const bytes = readFileSync(tarball);
  console.log(`wrote ${path.relative(ROOT, tarball)} (${(bytes.length / 1024 / 1024).toFixed(2)} MiB)`);
  console.log(`sha256 ${sha256(bytes)}`);
  if (!deterministic) {
    console.log("note: this tar is not GNU tar, so the archive is NOT byte-reproducible (the contents still are).");
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
