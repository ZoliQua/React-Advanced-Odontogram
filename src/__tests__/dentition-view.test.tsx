// Primary dentition view: public API behaviour on a real rendered chart.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { render, cleanup, waitFor, act } from "@testing-library/react";
import App from "../App";
import {
  __planEditedTeethForTest,
  __resetChartStateForTest,
  applyDentitionVisibility,
  getPlanChart,
  getPlanChanges,
  getStatusChart,
  importStatus,
  setChartMode,
  setDentitionView,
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
});
