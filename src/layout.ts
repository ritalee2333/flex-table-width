export type Mode = "auto" | "manual" | "fit";

export interface Layout {
  widths: number[];
  modes: Mode[];
  size: "auto" | "fixed" | "full";
}

export interface Limits {
  fit: number;
  sameLines: number;
  sameHeight: number;
}

export const MIN_WIDTH = 40;

export function total(widths: number[]): number {
  return widths.reduce((sum, width) => sum + width, 0);
}

export function initial(widths: number[]): Layout {
  return { widths, modes: widths.map(() => "auto"), size: "auto" };
}

export function isLayout(value: unknown): value is Layout {
  if (!value || typeof value !== "object") return false;
  const { widths, modes, size } = value as Layout;
  return Array.isArray(widths) && widths.length > 0 && widths.every(n => Number.isFinite(n) && n > 0)
    && Array.isArray(modes) && modes.length === widths.length
    && modes.every(mode => ["auto", "manual", "fit"].includes(mode))
    && ["auto", "fixed", "full"].includes(size);
}

// Use the same baseline throughout a gesture so reversing it also reverses rounding.
function distribute(widths: number[], indices: number[], delta: number, floor: number): number {
  if (!indices.length || !delta) return delta;
  const weights = indices.map(i => Math.max(0, widths[i] - (delta < 0 ? floor : 0)));
  let capacity = total(weights);
  if (!capacity) return delta;
  const amount = Math.max(-capacity, delta);
  let left = amount;
  indices.forEach((i, j) => {
    if (!weights[j]) return;
    const share = left * weights[j] / capacity;
    widths[i] += share;
    left -= share;
    capacity -= weights[j];
  });
  return delta - amount;
}

// Automatic columns absorb changes first. Saved widths survive a temporary narrow pane.
export function resizeTable(base: Layout, requested: number, available: number): Layout {
  const target = Math.min(available, Math.max(MIN_WIDTH * base.widths.length, requested));
  const floor = Math.min(MIN_WIDTH, target / base.widths.length);
  const widths = base.widths.map(w => Math.max(floor, w));
  const auto: number[] = [], protectedCols: number[] = [];
  base.modes.forEach((mode, i) => (mode === "auto" ? auto : protectedCols).push(i));
  const rest = distribute(widths, auto, target - total(widths), floor);
  distribute(widths, protectedCols, rest, floor);
  return { ...base, widths };
}

export function restore(saved: Layout, available: number): Layout {
  return resizeTable(saved, saved.size === "full" ? available : total(saved.widths), available);
}

// There are three opportunities to give up space, in descending order of preference.
function takeSpace(widths: number[], indices: number[], amount: number, limits: Limits[]): number {
  for (const tier of ["sameLines", "sameHeight", "minimum"] as const) {
    const floor = (i: number) => tier === "minimum" ? MIN_WIDTH : Math.max(MIN_WIDTH, limits[i][tier]);
    const room = (i: number) => widths[i] - floor(i);
    indices.sort((a, b) => room(b) - room(a) || a - b);
    for (const i of indices) {
      if (amount <= 0) return 0;
      const taken = Math.min(amount, Math.max(0, room(i)));
      widths[i] -= taken;
      amount -= taken;
    }
  }
  return amount;
}

export function resizeColumn(
  base: Layout,
  index: number,
  requested: number,
  limits: Limits[],
  mode: Mode = "manual"
): Layout {
  const widths = [...base.widths];
  const modes = [...base.modes];
  const auto: number[] = [], protectedCols: number[] = [];
  for (let i = index + 1; i < widths.length; i++) {
    (modes[i] === "auto" ? auto : protectedCols).push(i);
  }
  if (index < 0 || index >= widths.length - 1) return base;
  const target = Math.max(Math.min(MIN_WIDTH, widths[index]), requested);
  const change = target - widths[index];
  if (change > 0) {
    const rest = takeSpace(widths, auto, change, limits);
    widths[index] += change - takeSpace(widths, protectedCols, rest, limits);
  } else if (change < 0) {
    widths[index] = target;
    distribute(widths, auto.length ? auto : protectedCols, -change, 0);
  }
  modes[index] = mode;
  return { ...base, widths, modes };
}

export function resetColumn(base: Layout, index: number, natural: number[], available: number): Layout | null {
  const modes = base.modes.slice();
  modes[index] = "auto";
  if (base.size === "auto" && modes.every(mode => mode === "auto")) return null;
  const widths = natural.map((w, i) => modes[i] === "auto" ? w : base.widths[i]);
  return resizeTable({ ...base, modes, widths }, total(base.widths), available);
}
