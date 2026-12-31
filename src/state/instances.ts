// Per-instance runtime registry.
//
// The upstream engine keeps its tooth state, chart mode and DOM lookups in
// module scope. A page with two charts (for example a primary and permanent
// side-by-side review) must not share those values, so each caller supplies an
// instance id and this module swaps the active runtime in and out around every
// public engine operation.
//
// The registry is deliberately small: it owns the chart maps/version mode and
// the dentition view. Presentation settings stay session-wide, matching the
// engine's existing "globals" contract, while clinical tooth state is isolated.

import {
  applyChartRuntime,
  captureChartRuntime,
  createDefaultChartRuntime,
  type ChartRuntimeState,
} from "./chart";
import {
  getDentitionSeedsSnapshot,
  getDentitionView,
  resetDentitionView,
  setDentitionSeeds,
  setDentitionViewState,
  type DentitionView,
  type SeededDentitionSelection,
} from "./dentition";

type InstanceRuntime = {
  chart: ChartRuntimeState;
  dentition: DentitionView;
  dentitionSeeds: Map<number, SeededDentitionSelection>;
};

const runtimes = new Map<string, InstanceRuntime>();
const roots = new Map<string, ParentNode>();
let activeInstance = "default";

function runtimeFor(id: string): InstanceRuntime {
  const existing = runtimes.get(id);
  if (existing) return existing;
  const created: InstanceRuntime = {
    chart: createDefaultChartRuntime(),
    dentition: { dentition: "permanent" },
    dentitionSeeds: new Map(),
  };
  runtimes.set(id, created);
  return created;
}

function saveActive(): void {
  const runtime = runtimeFor(activeInstance);
  runtime.chart = captureChartRuntime();
  runtime.dentition = {
    dentition: getDentitionView().dentition,
    visibleTeeth: getDentitionView().visibleTeeth
      ? [...getDentitionView().visibleTeeth!]
      : undefined,
  };
  runtime.dentitionSeeds = getDentitionSeedsSnapshot();
}

function load(id: string): void {
  const runtime = runtimeFor(id);
  applyChartRuntime(runtime.chart);
  setDentitionViewState(runtime.dentition);
  setDentitionSeeds(runtime.dentitionSeeds);
}

/** Register the DOM subtree that belongs to an instance. */
export function registerInstanceRoot(id: string, root: ParentNode | null): void {
  if (root) roots.set(id, root);
}

export function getActiveInstanceId(): string {
  return activeInstance;
}

/** The root all engine DOM lookups should be scoped to. */
export function getActiveInstanceRoot(): ParentNode {
  return roots.get(activeInstance) ?? document;
}

/** Make `id` the active runtime, saving the previous one first. */
export function activateInstance(id: string): void {
  const next = id || "default";
  if (next === activeInstance) return;
  saveActive();
  activeInstance = next;
  load(next);
}

/**
 * Run `fn` against one instance and restore the previous active instance
 * afterwards. Public API calls use this so two mounted charts can interleave.
 */
export function withInstance<T>(id: string | undefined, fn: () => T): T {
  // Omitting the id means "whatever chart is active", preserving the upstream
  // single-instance API used by tests and by the shell's own callbacks.
  if (!id) return fn();
  const previous = activeInstance;
  const target = id;
  activateInstance(target);
  try {
    return fn();
  } finally {
    if (previous !== target) activateInstance(previous);
  }
}

/** Drop an instance's saved state (destroy/unmount). */
export function removeInstance(id: string): void {
  runtimes.delete(id);
  roots.delete(id);
  if (activeInstance === id) {
    activeInstance = "default";
    load("default");
  }
}

/** Test-only: clear every runtime and return to a fresh default instance. */
export function resetInstancesForTest(): void {
  runtimes.clear();
  roots.clear();
  activeInstance = "default";
  const created = runtimeFor("default");
  applyChartRuntime(created.chart);
  resetDentitionView();
}
