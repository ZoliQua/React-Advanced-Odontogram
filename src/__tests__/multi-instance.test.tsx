// Two advanced chart instances on one page.
import { createElement } from "react";
import { render, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OdontogramProvider } from "../OdontogramContext";
import OdontogramChartSurface from "../surfaces/OdontogramChartSurface";
import {
  __resetChartStateForTest,
  getStatusChart,
  importStatus,
} from "../odontogram";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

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

function gridIn(index: number): HTMLElement | null {
  return document.querySelectorAll<HTMLElement>("#toothGrid")[index] ?? null;
}

describe("per-instance runtime", () => {
  beforeEach(() => {
    installDomStubs();
    cleanup();
    document.body.innerHTML = "";
    __resetChartStateForTest();
  });

  afterEach(() => cleanup());

  it("keeps headless imports separate", () => {
    importStatus({ version: "2.22", teeth: { 11: { toothSelection: "implant" } } }, "h-a");
    importStatus({ version: "2.22", teeth: { 11: { toothSelection: "milktooth" } } }, "h-b");
    expect(getStatusChart("h-a").teeth[11].toothSelection).toBe("implant");
    expect(getStatusChart("h-b").teeth[11].toothSelection).toBe("milktooth");
  });

  it("keeps tooth state separate when two providers mount together", async () => {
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
    });
    await waitFor(() => {
      expect(gridIn(1)?.childElementCount).toBeGreaterThan(0);
    });

    importStatus(
      { version: "2.22", teeth: { 11: { toothSelection: "implant" } } },
      "chart-a",
    );
    importStatus(
      { version: "2.22", teeth: { 11: { toothSelection: "milktooth" } } },
      "chart-b",
    );

    expect(getStatusChart("chart-b").teeth[11].toothSelection).toBe("milktooth");
    expect(getStatusChart("chart-a").teeth[11].toothSelection).toBe("implant");
  });
});
