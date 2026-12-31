// Per-chart dentition view (primary preset + visible subset).
//
// Upstream owns the primary anatomy and the milk-tooth numbering rule. This
// module only selects which of the engine's existing slots belong to the view;
// it deliberately keeps no second primary tooth list.

export type Dentition = "permanent" | "primary";

export type DentitionView = {
  dentition: Dentition;
  /** Primary FDI numbers (51–85) or engine slot numbers (11–45). */
  visibleTeeth?: Array<number | string>;
};

const QUADRANTS = [1, 2, 3, 4] as const;
const PRIMARY_POSITIONS = [1, 2, 3, 4, 5] as const;

/** Engine slots used by the primary preset: 11–15, 21–25, 31–35, 41–45. */
export const PRIMARY_SLOTS: readonly number[] = QUADRANTS.flatMap((quadrant) =>
  PRIMARY_POSITIONS.map((position) => quadrant * 10 + position),
);

export const ALL_SLOTS: readonly number[] = QUADRANTS.flatMap((quadrant) =>
  [1, 2, 3, 4, 5, 6, 7, 8].map((position) => quadrant * 10 + position),
);

const PRIMARY_SLOT_SET = new Set(PRIMARY_SLOTS);

export function isPrimarySlot(toothNo: number): boolean {
  return PRIMARY_SLOT_SET.has(toothNo);
}

/** Convert a primary FDI number (51–85) to its engine slot (11–45). */
export function primaryFdiToSlot(toothNo: number): number {
  const quadrant = Math.floor(toothNo / 10);
  const position = toothNo % 10;
  if (quadrant < 5 || quadrant > 8 || position < 1 || position > 5) {
    return toothNo;
  }
  return (quadrant - 4) * 10 + position;
}

function normalizeVisible(toothNo: number, dentition: Dentition): number {
  if (dentition !== "primary") return toothNo;
  return toothNo >= 50 ? primaryFdiToSlot(toothNo) : toothNo;
}

let currentView: DentitionView = { dentition: "permanent" };

// Slots seeded by `setDentitionView("primary")`, with the toothSelection each
// slot had before seeding. Switching back to permanent restores only these
// slots (and only when the selection is still the seeded milktooth), so a
// charted condition or a later selection change is never overwritten.
export type SeededDentitionSelection = string | null;
const seededSelections = new Map<number, SeededDentitionSelection>();

export function recordDentitionSeeds(
  seeds: Array<{ toothNo: number; previousSelection: SeededDentitionSelection }>,
): void {
  for (const seed of seeds) {
    if (!seededSelections.has(seed.toothNo)) {
      seededSelections.set(seed.toothNo, seed.previousSelection);
    }
  }
}

export function getDentitionSeedsSnapshot(): Map<number, SeededDentitionSelection> {
  return new Map(seededSelections);
}

export function setDentitionSeeds(seeds: Map<number, SeededDentitionSelection>): void {
  seededSelections.clear();
  for (const [toothNo, selection] of seeds) seededSelections.set(toothNo, selection);
}

export function clearDentitionSeeds(): void {
  seededSelections.clear();
}

export function getDentitionView(): DentitionView {
  return currentView;
}

export function setDentitionViewState(view: DentitionView): void {
  currentView = {
    dentition: view.dentition === "primary" ? "primary" : "permanent",
    visibleTeeth: view.visibleTeeth ? [...view.visibleTeeth] : undefined,
  };
}

export function resetDentitionView(): void {
  currentView = { dentition: "permanent" };
  seededSelections.clear();
}

/** The engine slots that should render for the current view. */
export function visibleSlots(view: DentitionView = currentView): Set<number> {
  if (view.dentition !== "primary") return new Set(ALL_SLOTS);
  if (!view.visibleTeeth) return new Set(PRIMARY_SLOTS);
  return new Set(
    view.visibleTeeth
      .map((tooth) => normalizeVisible(Number(tooth), "primary"))
      .filter((tooth) => isPrimarySlot(tooth)),
  );
}

export function isToothVisible(
  toothNo: number,
  view: DentitionView = currentView,
): boolean {
  if (view.dentition !== "primary") return true;
  return isPrimarySlot(toothNo) && visibleSlots(view).has(toothNo);
}
