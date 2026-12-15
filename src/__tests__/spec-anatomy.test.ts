// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

// The published anatomy placement contract (`spec/anatomy.json`).
//
// `spec/geometry/` publishes forty tooth drawings and says nothing about which
// tooth uses which. This file closes that gap, and the tests below are mostly
// about the two artifacts agreeing: a placement naming a template the geometry
// does not have, or a drawn template no placement ever uses, would leave a hole
// in a chart that only a human looking at a picture would notice.
//
// Freshness works the same way as every other `spec/` artifact: the file is
// regenerated from the live profile, so a plain `npm test` fails the moment the
// quadrant mapping moves without the published copy moving with it.
import { describe, it, expect } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildAnatomySpec, ANATOMY_SPEC_VERSION } from "../spec/anatomySpec";
import { ALL_TEETH_FDI } from "../fhir/toFhirPerio";

const FILE = path.resolve(__dirname, "../../spec/anatomy.json");
const GEOMETRY_INDEX = path.resolve(__dirname, "../../spec/geometry/index.json");

const spec = await buildAnatomySpec();
const views = spec.views;
const everyPlacement = [
  ...views.permanent,
  ...views.permanentOcclusal,
  ...views.primary,
  ...views.primaryOcclusal,
];

describe("published anatomy spec — spec/anatomy.json stays in step", () => {
  it("matches the generator (run `npm run spec:anatomy` to refresh)", () => {
    const generated = JSON.parse(JSON.stringify(spec));
    if (process.env.SPEC_ANATOMY_WRITE) {
      mkdirSync(path.dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify(generated, null, 2) + "\n", "utf8");
    }
    expect(existsSync(FILE), `missing ${FILE} — run: npm run spec:anatomy`).toBe(true);
    expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(generated);
  });

  it("declares the document shape version", () => {
    expect(spec.specVersion).toBe(ANATOMY_SPEC_VERSION);
    expect(spec.profile).toBe("measured");
  });
});

describe("published anatomy spec — it places every tooth the engine charts", () => {
  it("covers all 32 permanent positions, once each", () => {
    // Not 'the map has 32 entries': the positions must be the SAME 32 the rest
    // of the contract is written over, or a chart drops a tooth silently.
    const teeth = views.permanent.map((p) => p.tooth);
    expect(teeth).toEqual([...ALL_TEETH_FDI].sort((a, b) => a - b));
    expect(new Set(teeth).size).toBe(teeth.length);
  });

  it("places a milk tooth on the permanent position it occupies", () => {
    // The engine charts a milk tooth as a `toothSelection`, never as a 5x/7x
    // number, so a consumer looking up tooth 54 would find nothing. The
    // deciduous views are keyed the way a chart is read.
    const teeth = views.primary.map((p) => p.tooth);
    // Widened to `number[]`: `ALL_TEETH_FDI` is a tuple of literals, so
    // `includes` would otherwise only accept one of those literals as its
    // argument -- which is the question being asked, not an assumption.
    const charted: readonly number[] = ALL_TEETH_FDI;
    expect(teeth.every((t) => charted.includes(t))).toBe(true);
    expect(teeth.some((t) => t >= 51 && t <= 85)).toBe(false);

    // Positions 1-5 of each quadrant, which is where the engine allows one.
    expect(teeth.map((t) => t % 10).every((position) => position >= 1 && position <= 5)).toBe(true);
    expect(new Set(teeth.map((t) => Math.floor(t / 10)))).toEqual(new Set([1, 2, 3, 4]));

    // ...and the template it names is still the deciduous drawing.
    expect(views.primary.every((p) => Number(p.template) >= 51)).toBe(true);
  });

  it("gives an occlusal view only to the posterior positions that have one", () => {
    const positions = new Set(views.permanentOcclusal.map((p) => p.tooth % 10));
    expect([...positions].sort()).toEqual([4, 5, 6, 7, 8]);
    expect(views.permanentOcclusal).toHaveLength(20);

    const primaryPositions = new Set(views.primaryOcclusal.map((p) => p.tooth % 10));
    expect([...primaryPositions].sort()).toEqual([4, 5]);
  });
});

describe("published anatomy spec — it agrees with the published geometry", () => {
  const index = JSON.parse(readFileSync(GEOMETRY_INDEX, "utf8")) as {
    templates: { template: string }[];
  };
  const drawn = new Set(index.templates.map((t) => t.template));

  it("names only templates the geometry publishes", () => {
    // The sharp end of this whole file. A placement naming `16_occlusal` or
    // `54_occ` would typecheck, serialize, and draw nothing.
    const missing = [...new Set(everyPlacement.map((p) => p.template))].filter((t) => !drawn.has(t));
    expect(missing).toEqual([]);
  });

  it("uses every template the geometry publishes", () => {
    // The other direction, and the one that catches a quadrant that was drawn
    // and then never wired up: forty drawings shipped, forty drawings used.
    const used = new Set(everyPlacement.map((p) => p.template));
    expect([...drawn].filter((t) => !used.has(t)).sort()).toEqual([]);
    expect(used.size).toBe(drawn.size);
  });
});

describe("published anatomy spec — the orientation it publishes is the engine's", () => {
  it("mirrors the left side of the mouth and rotates the lower arch", () => {
    // The whole reason sixteen drawings serve thirty-two teeth. Stated as the
    // rule rather than checked per tooth, so a single miswired quadrant fails.
    for (const placement of views.permanent) {
      const quadrant = Math.floor(placement.tooth / 10);
      expect(placement.mirror).toBe(quadrant === 2 || quadrant === 4);
      expect(placement.rotate).toBe(quadrant === 3 || quadrant === 4 ? 180 : 0);
    }
  });

  it("draws each mirrored pair from the same template", () => {
    // Tooth 26 is tooth 16's drawing reflected. If the pair ever named
    // different templates the two sides of a chart would stop matching.
    const byTooth = new Map(views.permanent.map((p) => [p.tooth, p]));
    for (const [tooth, placement] of byTooth) {
      const quadrant = Math.floor(tooth / 10);
      const partner = { 1: 2, 2: 1, 3: 4, 4: 3 }[quadrant]!;
      const twin = byTooth.get(partner * 10 + (tooth % 10))!;
      expect(twin.template).toBe(placement.template);
      expect(twin.rotate).toBe(placement.rotate);
      expect(twin.mirror).toBe(!placement.mirror);
    }
  });

  it("only publishes rotations it has described", () => {
    expect(new Set(everyPlacement.map((p) => p.rotate))).toEqual(new Set([0, 180]));
    expect(spec.transform.order).toEqual(["rotate", "mirror"]);
    expect(spec.transform.origin).toContain("viewBox centre");
    // Which reflection it is cannot be inferred and is the easiest thing to get
    // backwards, so the document has to say it in words.
    expect(spec.transform.mirror).toContain("VERTICAL");
    expect(spec.transform.mirror).toContain("left-right");
  });
});
