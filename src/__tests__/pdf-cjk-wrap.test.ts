// Part of React Advanced Odontogram - https://github.com/ZoliQua/React-Advanced-Odontogram
// Created by Zoltan Dul (https://github.com/ZoliQua) 2025-2026

// 2.9.1 — the PDF report's text wrap must measure, not count.
//
// `wrapPlainText` used to budget a fixed number of CHARACTERS per line, with
// the budget calibrated for Latin advance widths. Two things made that fail
// once Japanese and Korean shipped in 2.9.0:
//
//   1. A full-width glyph advances about twice what the budget assumes, so a
//      line that "fits" by character count runs past the right margin.
//   2. Japanese prose carries NO whitespace, so the word-level wrap had
//      nothing to break on. `pdf.disclaimer` in `ja` is 83 characters with
//      zero spaces: it came out as ONE line, 219.6 mm wide, drawn from
//      x = 15 mm on a 210 mm page — 24.6 mm of it off the paper. The footer
//      is on every report, so every Japanese PDF was affected.
//
// `drawText` passes no `maxWidth` to `doc.text`, so there is no second line of
// defence: whatever the wrap emits is what gets drawn.
//
// These tests drive the SAME exported helpers the assembler calls, with the
// SAME metrics its call sites pass, so what they observe is what production
// does — no `getTextWidth`, no font-metrics table, no approximation that
// only exists in the test.
import { describe, it, expect } from "vitest";
import { assemblePdf, PDF_PALETTES, textMetrics, textWidthMm, wrapPlainText, type PdfDocLike } from "../perioPdf";
import { translations } from "../i18n/translations";
import { LANGUAGES } from "../i18n/languages";

/** A4 portrait (210 mm) less the assembler's two 15 mm margins. */
const CONTENT_WIDTH_MM = 180;

/** Every wrapping call site in `assemblePdf`, with the exact arguments it
 *  passes. Kept as data so a new call site has an obvious place to land. */
const PROD_SITES = [
  { name: "caption", widthMm: CONTENT_WIDTH_MM, metrics: textMetrics(1.6, 9) },
  { name: "footer disclaimer", widthMm: CONTENT_WIDTH_MM, metrics: textMetrics(1.35, 7.5) },
  { name: "tooth-table legend", widthMm: CONTENT_WIDTH_MM, metrics: textMetrics(1.3, 7) },
  { name: "tooth-table group label", widthMm: 34 - 3.2, metrics: textMetrics((1.7 * 8) / 10, 8) },
  // The widest and the narrowest key/value tables the assembler builds
  // (`labelWidth` 45 @ 10 pt for patient data, 22 @ 7.5 pt for abbreviations).
  { name: "table value cell (widest)", widthMm: CONTENT_WIDTH_MM - 45 - 3.6, metrics: textMetrics((1.7 * 10) / 10, 10) },
  { name: "table label cell (narrowest)", widthMm: 22 - 3.6, metrics: textMetrics((1.7 * 7.5) / 10, 7.5) },
] as const;

describe("PDF text wrap: measured width, every language", () => {
  // The invariant the old wrap broke. Asserted over EVERY string of EVERY
  // locale rather than a hand-picked list, so neither a new language nor an
  // edited string can slip past it — the same registry-derived discipline the
  // 2.9.0 language tests adopted.
  it("never emits a line wider than the column it was given", () => {
    const offenders: string[] = [];
    for(const lang of LANGUAGES){
      for(const [key, value] of Object.entries(translations[lang])){
        if(typeof value !== "string" || value === "") continue;
        for(const site of PROD_SITES){
          for(const line of wrapPlainText(value, site.widthMm, site.metrics)){
            const w = textWidthMm(line, site.metrics);
            // A single character that is itself wider than the column cannot
            // be broken any further; anything else must fit.
            if(w > site.widthMm + 1e-9 && Array.from(line).length > 1){
              offenders.push(`${lang} ${key} @ ${site.name}: ${w.toFixed(1)}mm > ${site.widthMm}mm — "${line}"`);
            }
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("wraps the two CJK prose strings inside the content box", () => {
    // These are the strings that actually overflowed. Named explicitly so a
    // regression reads as "Japanese disclaimer" rather than as a count.
    const cases: { lang: "ja" | "ko" | "zh"; key: string; metrics: ReturnType<typeof textMetrics> }[] = [
      { lang: "ja", key: "pdf.disclaimer", metrics: textMetrics(1.35, 7.5) },
      { lang: "ja", key: "pdf.footer.legend", metrics: textMetrics(1.3, 7) },
      { lang: "ko", key: "pdf.disclaimer", metrics: textMetrics(1.35, 7.5) },
      { lang: "ko", key: "pdf.footer.legend", metrics: textMetrics(1.3, 7) },
      { lang: "zh", key: "pdf.disclaimer", metrics: textMetrics(1.35, 7.5) },
      { lang: "zh", key: "pdf.footer.legend", metrics: textMetrics(1.3, 7) },
    ];
    for(const c of cases){
      const text = translations[c.lang][c.key];
      expect(text, `${c.lang} ${c.key} must exist`).toBeTruthy();
      const lines = wrapPlainText(text, CONTENT_WIDTH_MM, c.metrics);
      for(const line of lines){
        expect(
          textWidthMm(line, c.metrics),
          `${c.lang} ${c.key}: "${line}"`,
        ).toBeLessThanOrEqual(CONTENT_WIDTH_MM);
      }
    }
  });

  it("breaks the Japanese disclaimer, which has no whitespace to break on", () => {
    const text = translations.ja["pdf.disclaimer"];
    // The precondition that defeated the old word-level wrap.
    expect(text).not.toMatch(/\s/);
    const m = textMetrics(1.35, 7.5);
    expect(textWidthMm(text, m)).toBeGreaterThan(CONTENT_WIDTH_MM);

    const lines = wrapPlainText(text, CONTENT_WIDTH_MM, m);
    expect(lines.length).toBeGreaterThan(1);
    // Nothing is dropped or duplicated by the intra-word break.
    expect(lines.join("")).toBe(text);
  });

  it("is what the retired character-budget wrap was not", () => {
    // The old implementation, inline, so the defect stays legible after the
    // fix: a character budget with no intra-word break.
    const charBudgetWrap = (text: string, maxChars: number): string[] => {
      const words = text.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let cur = "";
      for(const w of words){
        const cand = cur ? `${cur} ${w}` : w;
        if(cand.length > maxChars && cur){ lines.push(cur); cur = w; }else{ cur = cand; }
      }
      if(cur) lines.push(cur);
      return lines;
    };
    const m = textMetrics(1.35, 7.5);
    const text = translations.ja["pdf.disclaimer"];
    const old = charBudgetWrap(text, Math.floor(CONTENT_WIDTH_MM / 1.35));
    expect(old).toHaveLength(1);
    expect(textWidthMm(old[0], m)).toBeGreaterThan(CONTENT_WIDTH_MM);
  });
});

describe("PDF text wrap: character width classification", () => {
  it("counts full-width kana, kanji, hangul and fullwidth forms as wide", () => {
    const m = textMetrics(1, 10);
    for(const ch of ["ア", "あ", "診", "치", "唾", "、", "（", "Ａ"]){
      expect(textWidthMm(ch, m), `${ch} should be wide`).toBe(m.wideMm);
    }
  });

  it("counts HALFWIDTH katakana as narrow, because it is", () => {
    // U+FF61-FF9F is half-width. Treating it as wide would wrap Japanese text
    // pasted from an EMR twice as early as it needs to.
    const m = textMetrics(1, 10);
    for(const ch of ["ｱ", "ﾔ", "ﾞ", "ｶ"]){
      expect(textWidthMm(ch, m), `${ch} should be narrow`).toBe(m.narrowMm);
    }
  });

  it("counts Latin, Cyrillic and Arabic as narrow", () => {
    const m = textMetrics(1, 10);
    for(const ch of ["a", "ő", "ű", "Ж", "ع", "5", "-"]){
      expect(textWidthMm(ch, m), `${ch} should be narrow`).toBe(m.narrowMm);
    }
  });
});

describe("PDF text wrap: kinsoku", () => {
  it("never starts a line with closing punctuation", () => {
    const m = textMetrics(1.35, 7.5);
    // Deliberately seeds a break right before a forbidden character.
    const text = "診査診断説明文書歯科医院患者氏名生年月日検査日所見。治療計画、経過観察）要再評価";
    for(const width of [12, 18, 24, 31, 40, 55]){
      for(const line of wrapPlainText(text, width, m)){
        expect("、。）".includes(Array.from(line)[0]), `width ${width}: "${line}"`).toBe(false);
      }
    }
  });
});

type FakeDoc = PdfDocLike & { calls: string[] };

function fakeDoc(): FakeDoc {
  const calls: string[] = [];
  const doc: FakeDoc = {
    calls,
    text: (t: string) => { calls.push(`text:${t}`); return doc; },
    addImage: () => doc,
    addPage: () => { calls.push("addPage"); return doc; },
    setFontSize: () => doc,
    setFont: () => doc,
    setTextColor: () => doc,
    setFillColor: () => doc,
    setDrawColor: () => doc,
    setLineWidth: () => doc,
    rect: () => doc,
    line: () => doc,
    save: () => { calls.push("save"); },
    internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
  };
  return doc;
}

describe("assemblePdf with Japanese prose", () => {
  it("draws the disclaimer as several lines, none of them over-wide", () => {
    const doc = fakeDoc();
    assemblePdf(
      { patientData: true, odontogramChart: false, odontogramDescription: false,
        individualNotes: false, perioStatus: false, perioDescription: false },
      {
        hasPerio: false,
        reportTitle: translations.ja["pdf.reportTitle"],
        footer: {
          disclaimer: translations.ja["pdf.disclaimer"],
          // The stamp lines are drawn verbatim, never wrapped — present only
          // so the fixture satisfies `PdfFooter`.
          generated: "",
          repoUrl: "",
          doi: "",
        },
        palette: PDF_PALETTES.blue,
        patient: [{ label: translations.ja["pdf.field.patientName"], value: "山田太郎" }],
        odontogramPng: "",
        odontogramCaption: "",
        odontogramFindings: [],
        individualNotes: [],
        perioPng: "",
        perioMetrics: [],
        abbreviations: [],
      },
      () => doc,
    );

    const m = textMetrics(1.35, 7.5);
    const drawn = doc.calls
      .filter((c) => c.startsWith("text:"))
      .map((c) => c.slice("text:".length));
    const fromDisclaimer = drawn.filter((s) => s !== "" && translations.ja["pdf.disclaimer"].includes(s));
    // The whole disclaimer reached the page...
    expect(fromDisclaimer.join("")).toContain(translations.ja["pdf.disclaimer"].slice(0, 20));
    // ...across more than one line, every one of them inside the content box.
    expect(fromDisclaimer.length).toBeGreaterThan(1);
    for(const line of fromDisclaimer){
      expect(textWidthMm(line, m), `"${line}"`).toBeLessThanOrEqual(CONTENT_WIDTH_MM);
    }
  });
});
