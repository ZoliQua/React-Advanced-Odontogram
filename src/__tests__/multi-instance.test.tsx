// Two advanced chart instances on one page.
import { createElement } from "react";
import { render, waitFor, cleanup, fireEvent } from "@testing-library/react";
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

  it("stops listening to a destroyed chart", async () => {
    const tree = (withB: boolean) =>
      createElement(
        "div",
        null,
        createElement(
          OdontogramProvider,
          { language: "en", instanceId: "chart-a" },
          createElement(OdontogramChartSurface),
        ),
        withB
          ? createElement(
              OdontogramProvider,
              { language: "en", instanceId: "chart-b" },
              createElement(OdontogramChartSurface),
            )
          : null,
      );

    const { rerender } = render(tree(true));
    await waitFor(() => {
      expect(document.querySelectorAll(".odontogram-root")).toHaveLength(2);
      expect(gridIn(0)?.childElementCount).toBeGreaterThan(0);
      expect(gridIn(1)?.childElementCount).toBeGreaterThan(0);
    });

    const cellA = gridIn(0)!.querySelector<HTMLElement>('[data-tooth="16"]');
    const cellB = gridIn(1)!.querySelector<HTMLElement>('[data-tooth="16"]');
    expect(cellA).toBeTruthy();
    expect(cellB).toBeTruthy();

    rerender(tree(false));
    await waitFor(() => {
      expect(document.querySelectorAll(".odontogram-root")).toHaveLength(1);
    });

    // Make chart-a active, then fire an event in chart-b's leftover DOM.
    fireEvent.pointerDown(cellA!);
    fireEvent.pointerDown(cellB!);

    // The stale listener must not revive chart-b and steal the id-less call.
    importStatus({ version: "2.22", teeth: { 16: { toothSelection: "implant" } } });
    expect(getStatusChart("chart-a").teeth[16].toothSelection).toBe("implant");
  });

  it("activates the instance that receives a pointer event", async () => {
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
      expect(gridIn(0)?.childElementCount).toBeGreaterThan(0);
      expect(gridIn(1)?.childElementCount).toBeGreaterThan(0);
    });

    importStatus(
      { version: "2.22", teeth: { 16: { toothSelection: "none" } } },
      "chart-a",
    );
    importStatus(
      { version: "2.22", teeth: { 16: { toothSelection: "tooth-base" } } },
      "chart-b",
    );

    const cellB = gridIn(1)!.querySelector<HTMLElement>('[data-tooth="16"]');
    expect(cellB).toBeTruthy();
    fireEvent.pointerDown(cellB!);
    fireEvent.pointerMove(cellB!);
    fireEvent.pointerUp(cellB!);

    // An id-less call now targets the chart that received the event.
    importStatus({ version: "2.22", teeth: { 16: { toothSelection: "implant" } } });
    expect(getStatusChart("chart-b").teeth[16].toothSelection).toBe("implant");
    expect(getStatusChart("chart-a").teeth[16].toothSelection).toBe("none");

    const cellA = gridIn(0)!.querySelector<HTMLElement>('[data-tooth="16"]');
    expect(cellA).toBeTruthy();
    fireEvent.pointerDown(cellA!);

    importStatus({ version: "2.22", teeth: { 16: { toothSelection: "tooth-base" } } });
    expect(getStatusChart("chart-a").teeth[16].toothSelection).toBe("tooth-base");
    expect(getStatusChart("chart-b").teeth[16].toothSelection).toBe("implant");
  });
});
