// Primary dentition view: public API behaviour on a real rendered chart.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { render, cleanup, waitFor, act, fireEvent } from "@testing-library/react";
import App from "../App";
import { OdontogramProvider } from "../OdontogramContext";
import OdontogramChartSurface from "../surfaces/OdontogramChartSurface";
import {
  __planEditedTeethForTest,
  __resetChartStateForTest,
  acceptDualStateConfirm,
  applyDentitionVisibility,
  getDentitionView,
  getPlanChart,
  getPlanChanges,
  getStatusChart,
  importStatus,
  isDualStateConfirmPending,
  setChartMode,
  setDentitionView,
  setPerioSite,
  setToothAnatomy,
} from "../odontogram";

vi.setConfig({ testTimeout: 60000, hookTimeout: 60000 });

function installDomStubs() {
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false;
    },
  })) as unknown as typeof window.matchMedia;
  if (typeof (globalThis as { ResizeObserver?: unknown }).ResizeObserver === "undefined") {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}

beforeEach(async () => {
  installDomStubs();
  cleanup();
  document.body.innerHTML = "";
  __resetChartStateForTest();
  await setToothAnatomy("classic");
});

afterEach(async () => {
  cleanup();
  await setToothAnatomy("classic");
});

async function waitForGrid() {
  await waitFor(() => {
    const grid = document.getElementById("toothGrid");
    expect(grid && grid.childElementCount).toBeGreaterThan(0);
  });
}

function cellsFor(toothNo: number): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-tooth="${toothNo}"]`));
}

function gridIn(index: number): HTMLElement | null {
  return document.querySelectorAll<HTMLElement>("#toothGrid")[index] ?? null;
}

describe("dentition view", () => {
  it("seeds visible primary slots, hides the rest and never overwrites charted state", async () => {
    render(createElement(App, { language: "en" }));
    await waitForGrid();

    await act(async () => {
      importStatus({
        version: "2.22",
        teeth: {
          11: { toothSelection: "implant" },
          16: { toothSelection: "none" },
        },
      });
    });

    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: [51, 61] });
    });

    const payload = getStatusChart();
    expect(payload.teeth[11].toothSelection).toBe("implant"); // charted selection kept
    expect(payload.teeth[21].toothSelection).toBe("milktooth"); // visible primary slot seeded
    expect(payload.teeth[13].toothSelection).not.toBe("milktooth"); // not in visible subset
    expect(payload.teeth[16].toothSelection).toBe("none"); // charted missing tooth kept

    for (const toothNo of [11, 21]) {
      for (const cell of cellsFor(toothNo)) {
        expect(cell.getAttribute("data-odontogram-hidden")).toBeNull();
      }
    }
    for (const toothNo of [13, 15, 16]) {
      const cells = cellsFor(toothNo);
      expect(cells.length).toBeGreaterThan(0);
      for (const cell of cells) {
        expect(cell.getAttribute("data-odontogram-hidden")).toBe("true");
      }
    }

    await act(async () => {
      setDentitionView({ dentition: "permanent" });
    });
    // The seeded milk tooth is restored; the charted implant is kept.
    expect(getStatusChart().teeth[21].toothSelection).toBe("tooth-base");
    expect(getStatusChart().teeth[11].toothSelection).toBe("implant");
    for (const toothNo of [13, 16]) {
      expect(
        cellsFor(toothNo).every((cell) => cell.getAttribute("data-odontogram-hidden") === null),
      ).toBe(true);
    }

    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: ["71"] }); // slot 31
    });
    const slotCells = cellsFor(31);
    expect(slotCells.length).toBeGreaterThan(0);
    slotCells.forEach((cell) => cell.setAttribute("data-odontogram-hidden", "true"));

    await act(async () => {
      applyDentitionVisibility();
    });
    expect(
      slotCells.every((cell) => cell.getAttribute("data-odontogram-hidden") === null),
    ).toBe(true);
  });

  it("leaves a tooth-base slot that already carries a finding alone", async () => {
    render(createElement(App, { language: "en" }));
    await waitForGrid();

    // `tooth-base` means only "present natural tooth" — this one carries a
    // permanent tooth's caries and filling, which must not be redrawn as the
    // deciduous predecessor's.
    await act(async () => {
      importStatus({
        version: "2.22",
        teeth: {
          12: {
            toothSelection: "tooth-base",
            caries: ["occlusal"],
            fillingSurfaces: ["occlusal"],
            fillingSurfaceMaterials: { occlusal: "composite" },
          },
        },
      });
    });

    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: [52, 62] }); // slots 12, 22
    });

    const payload = getStatusChart();
    expect(payload.teeth[12].toothSelection).toBe("tooth-base"); // finding present -> not seeded
    expect(payload.teeth[12].fillingSurfaces).toEqual(["occlusal"]); // and untouched
    expect(payload.teeth[22].toothSelection).toBe("milktooth"); // pristine slot still seeded

    // Seeding and visibility are independent: the slot is skipped, not hidden.
    for (const cell of cellsFor(12)) {
      expect(cell.getAttribute("data-odontogram-hidden")).toBeNull();
    }
  });

  it("keeps a seeded milk tooth that has since been charted", async () => {
    render(createElement(App, { language: "en" }));
    await waitForGrid();

    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: [54, 64] }); // slots 14, 24
    });
    expect(getStatusChart().teeth[14].toothSelection).toBe("milktooth");
    expect(getStatusChart().teeth[24].toothSelection).toBe("milktooth");

    // A finding charted on the milk tooth itself.
    await act(async () => {
      setPerioSite(14, "B", { pd: 4 });
    });

    await act(async () => {
      setDentitionView({ dentition: "permanent" });
    });

    const payload = getStatusChart();
    // 14 stays a milk tooth: the finding belongs to the deciduous tooth, so the
    // view hands back a persisting primary tooth rather than moving the finding
    // onto the permanent successor.
    expect(payload.teeth[14].toothSelection).toBe("milktooth");
    expect(payload.teeth[14].perio.pd.B).toBe(4);
    // 24 was never charted, so it is restored as before.
    expect(payload.teeth[24].toothSelection).toBe("tooth-base");
  });

  it("routes the milktooth seeding through the dual-chart edit gate", async () => {
    render(createElement(App, { language: "en" }));
    await waitForGrid();

    await act(async () => {
      importStatus({ version: "2.22", teeth: { 11: { toothSelection: "tooth-base" } } });
    });
    await act(async () => {
      setChartMode("plan");
    });
    await act(async () => {
      setChartMode("status");
    });

    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: [51] });
    });

    // Status seeding mirrors into the plan chart, so no phantom plan change.
    expect(getStatusChart().teeth[11].toothSelection).toBe("milktooth");
    expect(getPlanChart().teeth[11].toothSelection).toBe("milktooth");
    expect(getPlanChanges()).toEqual([]);

    // Plan mode: the seeded teeth are marked plan-edited.
    await act(async () => {
      setChartMode("plan");
    });
    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: [61] });
    });
    expect(__planEditedTeethForTest()).toContain(21);
  });

  it("shows the demo dentition view switch and switches the view", async () => {
    render(createElement(App, { language: "en", showDentitionViewToggle: true }));
    await waitForGrid();

    const permanent = document.getElementById("btnDentitionViewPermanent") as HTMLButtonElement;
    const primary = document.getElementById("btnDentitionViewPrimary") as HTMLButtonElement;
    expect(permanent).toBeTruthy();
    expect(primary).toBeTruthy();
    expect(permanent.getAttribute("aria-pressed")).toBe("true");
    expect(primary.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(primary);
    expect(primary.getAttribute("aria-pressed")).toBe("true");
    expect(permanent.getAttribute("aria-pressed")).toBe("false");
    expect(getStatusChart().teeth[11].toothSelection).toBe("milktooth");
    expect(cellsFor(16).every((cell) => cell.getAttribute("data-odontogram-hidden") === "true")).toBe(true);

    fireEvent.click(permanent);
    expect(permanent.getAttribute("aria-pressed")).toBe("true");
    expect(cellsFor(16).every((cell) => cell.getAttribute("data-odontogram-hidden") === null)).toBe(true);
    expect(getStatusChart().teeth[11].toothSelection).toBe("tooth-base");
    expect(getStatusChart().teeth[21].toothSelection).toBe("tooth-base");
  });

  it("reports the view through the public API and hands back a copy", async () => {
    render(createElement(App, { language: "en" }));
    await waitForGrid();

    expect(getDentitionView()).toEqual({ dentition: "permanent", visibleTeeth: undefined });

    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: [51, 61] });
    });
    const view = getDentitionView();
    expect(view.dentition).toBe("primary");
    expect(view.visibleTeeth).toEqual([51, 61]);

    // Mutating the result must not reach the engine.
    view.dentition = "permanent";
    view.visibleTeeth!.push(71);
    expect(getDentitionView().dentition).toBe("primary");
    expect(getDentitionView().visibleTeeth).toEqual([51, 61]);
  });

  it("applies a deferred confirm write to the named instance only", async () => {
    render(
      createElement(
        "div",
        null,
        createElement(
          OdontogramProvider,
          { language: "en", instanceId: "chart-a" },
          createElement(OdontogramChartSurface),
        ),
        createElement(
          OdontogramProvider,
          { language: "en", instanceId: "chart-b" },
          createElement(OdontogramChartSurface),
        ),
      ),
    );

    await waitFor(() => {
      expect(document.querySelectorAll(".odontogram-root")).toHaveLength(2);
      expect(gridIn(0)?.childElementCount).toBeGreaterThan(0);
      expect(gridIn(1)?.childElementCount).toBeGreaterThan(0);
    });

    const cellA = gridIn(0)!.querySelector<HTMLElement>('[data-tooth="11"]');
    const cellB = gridIn(1)!.querySelector<HTMLElement>('[data-tooth="11"]');
    expect(cellA).toBeTruthy();
    expect(cellB).toBeTruthy();

    // Plan-edit slot 11 in chart-b, then return chart-b to status mode.
    fireEvent.pointerDown(cellB!);
    await act(async () => {
      importStatus({ version: "2.22", teeth: { 11: { toothSelection: "tooth-base" } } }, "chart-b");
    });
    fireEvent.pointerDown(cellB!);
    await act(async () => {
      setChartMode("plan");
      setPerioSite(11, "MB", { pd: 5 });
      setChartMode("status");
    });
    expect(__planEditedTeethForTest()).toContain(11);

    // Switch the active chart to chart-a. Its plan-edit set stays empty.
    fireEvent.pointerDown(cellA!);
    expect(__planEditedTeethForTest()).not.toContain(11);

    // Chart-b seeding is deferred because slot 11 is plan-edited there.
    await act(async () => {
      setDentitionView({ dentition: "primary", visibleTeeth: [51, 61] }, "chart-b");
    });
    expect(isDualStateConfirmPending()).toBe(true);
    // The view is deferred with the write: until the user answers, the public
    // getter still reports the previous view, on the named instance.
    expect(getDentitionView("chart-b").dentition).toBe("permanent");
    expect(getStatusChart("chart-b").teeth[11].toothSelection).toBe("tooth-base");
    expect(getStatusChart("chart-a").teeth[11]?.toothSelection).not.toBe("milktooth");

    // Accept while chart-a is active: both seeds and the unplanned mirror belong to chart-b.
    await act(async () => {
      acceptDualStateConfirm();
    });
    expect(isDualStateConfirmPending()).toBe(false);
    expect(getDentitionView("chart-b").dentition).toBe("primary");
    expect(getDentitionView("chart-a").dentition).toBe("permanent");
    expect(getStatusChart("chart-b").teeth[11].toothSelection).toBe("milktooth");
    expect(getStatusChart("chart-b").teeth[21].toothSelection).toBe("milktooth");
    expect(getStatusChart("chart-a").teeth[11]?.toothSelection).not.toBe("milktooth");
    expect(getStatusChart("chart-a").teeth[21]?.toothSelection).not.toBe("milktooth");

    fireEvent.pointerDown(cellB!);
    const planB = getPlanChart();
    expect(planB.teeth[11].toothSelection).toBe("tooth-base");
    expect(planB.teeth[21].toothSelection).toBe("milktooth");

    fireEvent.pointerDown(cellA!);
    const planA = getPlanChart();
    expect(planA.teeth[21]?.toothSelection).not.toBe("milktooth");
  });
});
