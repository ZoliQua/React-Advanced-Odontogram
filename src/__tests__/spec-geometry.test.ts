// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

// The published reference anatomy (`spec/geometry/`) — freshness and substance.
//
// This artifact is the one `spec/` member NOT generated from TypeScript: the SVG
// path parser lives in `tools/toothgen/svgpath.py` and reimplementing it here to
// get a `*_WRITE=1` freshness test would be a second definition of the hardest
// part of the artwork pipeline. So the freshness contract is inverted instead —
// `index.json` records the sha256 of every template it was flattened FROM, and
// this suite hashes the templates on disk. Regenerating the artwork
// (`tools/toothgen/build.py`) without regenerating the geometry therefore fails
// `npm test`, in CI, naming the template that moved.
//
// What this suite does NOT check is whether a published polyline is still within
// tolerance of the curve it replaced — that needs the Bezier the SVG holds, and
// it is checked where the parser is, by sampling the original curve, in
// `tools/toothgen/test_geometry.py`. The split is deliberate and the division is
// clean: every fact derivable from the template's MARKUP is asserted here
// (registration, viewBox, the layer vocabulary, the shape inventory, the paint
// references), every fact needing its GEOMETRY is asserted there.
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const MEASURED = path.join(ROOT, "src/assets/teeth-svgs/measured");
const GEOMETRY = path.join(ROOT, "spec/geometry");
const REBUILD = "run: python3 tools/toothgen/build_geometry.py";

type Ring = { closed: boolean; points: [number, number][] };
type Shape = { element: string; layer: number | null; id?: string; style: Record<string, string>; rings: Ring[] };
type Layer = { id: string | null; path: (string | null)[]; parent: number | null; style: Record<string, string>; data: Record<string, string> };
type Doc = {
  geometryVersion: string;
  template: string;
  viewBox: { minX: number; minY: number; width: number; height: number };
  flattenTolerance: number;
  coordinatePrecision: number;
  registration: Record<string, string>;
  paints: Record<string, { type: string; attributes: Record<string, string>; stops: Record<string, string>[] }>;
  layers: Layer[];
  shapes: Shape[];
};
type Index = {
  geometryVersion: string;
  flattenTolerance: number;
  coordinatePrecision: number;
  templateCount: number;
  templates: {
    template: string; file: string; source: string; sourceSha256: string; sha256: string;
    viewBox: Doc["viewBox"]; layerCount: number; shapeCount: number; ringCount: number; pointCount: number;
  }[];
};

const templates = readdirSync(MEASURED).filter((f) => f.endsWith(".svg")).sort();
const index: Index = JSON.parse(readFileSync(path.join(GEOMETRY, "index.json"), "utf8"));
const docs = new Map<string, Doc>(
  templates.map((f) => {
    const name = f.replace(/\.svg$/, "");
    const file = path.join(GEOMETRY, `${name}.json`);
    return [name, existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Doc) : (null as unknown as Doc)];
  }),
);
const svgs = new Map<string, string>(
  templates.map((f) => [f.replace(/\.svg$/, ""), readFileSync(path.join(MEASURED, f), "utf8")]),
);

/** The `<svg …>` start tag, where every registration attribute lives. */
function rootTag(text: string): string {
  const start = text.indexOf("<svg");
  return text.slice(start, text.indexOf(">", start) + 1);
}

function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

/** Everything after `</defs>` — the drawing, without the paint definitions. */
function body(text: string): string {
  return text.slice(text.indexOf("</defs>"));
}

describe("published geometry — it still describes the templates on disk", () => {
  it("covers every measured template, and nothing else", () => {
    expect(templates.length).toBe(40);
    expect(index.templateCount).toBe(index.templates.length);
    expect(index.templates.map((e) => e.template).sort()).toEqual(
      templates.map((f) => f.replace(/\.svg$/, "")).sort(),
    );
    const published = readdirSync(GEOMETRY).filter((f) => f.endsWith(".json")).sort();
    expect(published).toEqual(["index.json", ...index.templates.map((e) => e.file)].sort());
  });

  it("was built from exactly these template bytes (the freshness guard)", () => {
    const stale: string[] = [];
    for (const entry of index.templates) {
      const file = path.join(ROOT, entry.source);
      expect(existsSync(file), `${entry.source} is missing`).toBe(true);
      const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
      if (sha !== entry.sourceSha256) stale.push(entry.template);
    }
    expect(stale, `the artwork changed under the published geometry — ${REBUILD}`).toEqual([]);
  });

  it("publishes the documents the index digests (no hand-edited coordinate)", () => {
    // `sourceSha256` catches artwork that moved under the geometry; this catches
    // geometry that moved under the artwork. Together they are what lets the npm
    // suite police a Python-generated artifact without re-running the generator.
    const tampered: string[] = [];
    for (const entry of index.templates) {
      const file = path.join(GEOMETRY, entry.file);
      const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
      if (sha !== entry.sha256) tampered.push(entry.file);
    }
    expect(tampered, `a published geometry file does not match its digest — ${REBUILD}`).toEqual([]);
  });

  it("publishes a document per template, agreeing with the index", () => {
    for (const entry of index.templates) {
      const doc = docs.get(entry.template);
      expect(doc, `${entry.file} is missing — ${REBUILD}`).toBeTruthy();
      const rings = doc.shapes.flatMap((s) => s.rings);
      expect({
        template: doc.template,
        viewBox: doc.viewBox,
        layerCount: doc.layers.length,
        shapeCount: doc.shapes.length,
        ringCount: rings.length,
        pointCount: rings.reduce((n, r) => n + r.points.length, 0),
      }).toEqual({
        template: entry.template,
        viewBox: entry.viewBox,
        layerCount: entry.layerCount,
        shapeCount: entry.shapeCount,
        ringCount: entry.ringCount,
        pointCount: entry.pointCount,
      });
      expect(doc.geometryVersion).toBe(index.geometryVersion);
      expect(doc.flattenTolerance).toBe(index.flattenTolerance);
      expect(doc.coordinatePrecision).toBe(index.coordinatePrecision);
    }
  });
});

describe("published geometry — every fact the markup carries", () => {
  it("repeats each template's viewBox exactly", () => {
    for (const [name, doc] of docs) {
      const raw = attributes(rootTag(svgs.get(name)!)).viewBox.trim().split(/[\s,]+/).map(Number);
      expect([doc.viewBox.minX, doc.viewBox.minY, doc.viewBox.width, doc.viewBox.height], name).toEqual(raw);
    }
  });

  it("repeats every registration attribute verbatim, as a string", () => {
    // Verbatim matters: `data-cej-y="49.045"` is a measured anchor and
    // `measured.ts` derives the perio baseline from it. Reformatting it to a
    // number here would be a second rounding of a value the artwork already
    // rounded once.
    let anchors = 0;
    for (const [name, doc] of docs) {
      const want = Object.fromEntries(
        Object.entries(attributes(rootTag(svgs.get(name)!))).filter(
          ([k]) => k.startsWith("data-") && k !== "data-active",
        ),
      );
      expect(doc.registration, name).toEqual(want);
      if ("data-cej-y" in want) anchors += 1;
    }
    expect(anchors).toBe(26); // the lateral templates; the occlusal views have no CEJ
  });

  it("lists the layer ids in the template's own document order", () => {
    for (const [name, doc] of docs) {
      const declared = [...body(svgs.get(name)!).matchAll(/<g\b([^>]*)>/g)].map(
        (m) => /\bid="([^"]*)"/.exec(m[1])?.[1] ?? null,
      );
      expect(doc.layers.map((l) => l.id), name).toEqual(declared);
    }
  });

  it("carries one shape per drawable element, in paint order", () => {
    for (const [name, doc] of docs) {
      const drawable = [...body(svgs.get(name)!).matchAll(/<(path|ellipse|circle|line|polygon|polyline)\b/g)].map(
        (m) => m[1],
      );
      expect(doc.shapes.map((s) => s.element), name).toEqual(drawable);
      expect(doc.shapes.map((s) => s.id ?? null), name).toEqual(
        [...body(svgs.get(name)!).matchAll(/<(?:path|ellipse|circle|line|polygon|polyline)\b([^>]*)>/g)].map(
          (m) => /\bid="([^"]*)"/.exec(m[1])?.[1] ?? null,
        ),
      );
    }
  });

  it("omits `data-active` only because every template ships it as 1", () => {
    // The attribute is the engine's render switch, not data. The omission saves
    // 16 000 copies of a constant — but only stays honest while the constant
    // holds, which is what this asserts.
    let seen = 0;
    for (const [name, text] of svgs) {
      const values = new Set([...text.matchAll(/\sdata-active="([^"]*)"/g)].map((m) => m[1]));
      expect([...values], name).toEqual(["1"]);
      seen += 1;
    }
    expect(seen).toBe(40);
    for (const doc of docs.values()) {
      for (const layer of doc.layers) expect(layer.data["data-active"]).toBeUndefined();
    }
  });

  it("defines every gradient a style refers to", () => {
    let refs = 0;
    for (const [name, doc] of docs) {
      for (const shape of doc.shapes) {
        for (const value of Object.values(shape.style)) {
          for (const m of value.matchAll(/url\(#([^)]+)\)/g)) {
            refs += 1;
            expect(doc.paints[m[1]], `${name}: ${m[1]}`).toBeTruthy();
            expect(doc.paints[m[1]].stops.length, `${name}: ${m[1]}`).toBeGreaterThan(0);
          }
        }
      }
      const declared = new Set([...svgs.get(name)!.matchAll(/<(?:linear|radial)Gradient[^>]*\sid="([^"]*)"/g)].map((m) => m[1]));
      expect(new Set(Object.keys(doc.paints)), name).toEqual(declared);
    }
    expect(refs).toBeGreaterThan(100);
  });
});

describe("published geometry — the shape of the data", () => {
  it("rounds no coordinate finer than it declares", () => {
    // Collected and asserted once, not per coordinate: there are ~300 000 of
    // them, and 600 000 `expect` calls take long enough to trip the 5 s test
    // timeout under a parallel run. The failure message is better for it too —
    // it names the offenders instead of stopping at the first.
    const decimals = index.coordinatePrecision;
    const offenders: string[] = [];
    let counted = 0;
    for (const [name, doc] of docs) {
      for (const shape of doc.shapes) {
        for (const ring of shape.rings) {
          for (const [x, y] of ring.points) {
            counted += 1;
            if (!Number.isFinite(x) || !Number.isFinite(y)) offenders.push(`${name}: ${x},${y} is not finite`);
            else if (Number(x.toFixed(decimals)) !== x || Number(y.toFixed(decimals)) !== y) {
              offenders.push(`${name}: ${x},${y} has more than ${decimals} decimals`);
            }
          }
        }
      }
    }
    expect(offenders.slice(0, 5)).toEqual([]);
    expect(counted).toBeGreaterThan(200_000); // the walk really did visit the geometry
  });

  it("never repeats a closed ring's first point at its end", () => {
    // A consumer closes the ring itself (`grid::polygonGrob` does). A repeated
    // point would make it draw a zero-length segment, which `stroke-linecap:
    // round` renders as a dot.
    const repeated: string[] = [];
    let closedRings = 0;
    for (const [name, doc] of docs) {
      for (const shape of doc.shapes) {
        for (const ring of shape.rings) {
          if (!ring.closed || ring.points.length < 2) continue;
          closedRings += 1;
          const [first] = ring.points;
          const last = ring.points[ring.points.length - 1];
          if (first[0] === last[0] && first[1] === last[1]) repeated.push(`${name}: ${shape.id ?? shape.element}`);
        }
      }
    }
    expect(repeated.slice(0, 5)).toEqual([]);
    expect(closedRings).toBeGreaterThan(1000);
  });

  it("keeps `layer` and `path` consistent with the parent chain", () => {
    for (const [name, doc] of docs) {
      doc.layers.forEach((layer, i) => {
        const chain: (string | null)[] = [];
        for (let node: Layer | undefined = layer; node; node = node.parent === null ? undefined : doc.layers[node.parent]) {
          chain.unshift(node.id);
        }
        expect(layer.path, `${name}#${i}`).toEqual(chain);
        if (layer.parent !== null) expect(layer.parent).toBeLessThan(i);
      });
      for (const shape of doc.shapes) {
        if (shape.layer !== null) expect(shape.layer, name).toBeLessThan(doc.layers.length);
      }
    }
  });

  it("names the engine's own colour tokens rather than bare hexes", () => {
    const tokens = new Set<string>();
    for (const doc of docs.values()) {
      for (const shape of doc.shapes) {
        for (const value of Object.values(shape.style)) {
          const m = /var\((--[\w-]+)/.exec(value);
          if (m) tokens.add(m[1]);
        }
      }
    }
    expect(tokens.size).toBeGreaterThan(20);
    expect([...tokens].filter((t) => !t.startsWith("--odon-"))).toEqual([]);
  });

  it("holds both closed and open rings, so `closed` is not a constant", () => {
    const flags = new Set<boolean>();
    for (const doc of docs.values()) {
      for (const shape of doc.shapes) for (const ring of shape.rings) flags.add(ring.closed);
    }
    expect([...flags].sort()).toEqual([false, true]);
  });
});
