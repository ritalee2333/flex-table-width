import type { Layout, Mode } from "./layout.ts";

export interface Span {
  row: number;
  col: number;
  height: number;
  width: number;
}

export interface ShapeChange {
  axis: "row" | "col";
  at: number;
  delta: number;
}

export function validSpan(value: unknown): value is Span {
  if (!value || typeof value !== "object") return false;
  const { row, col, height, width } = value as Span;
  return [row, col, height, width].every(Number.isSafeInteger) && row >= 0 && col >= 0
    && height >= 1 && width >= 1 && (height > 1 || width > 1) && (row > 0 || height === 1);
}

export function intersects(a: Span, b: Span) {
  return a.row < b.row + b.height && b.row < a.row + a.height
    && a.col < b.col + b.width && b.col < a.col + a.width;
}

export function covers(a: Span, b: Span) {
  return a.row <= b.row && a.col <= b.col
    && a.row + a.height >= b.row + b.height && a.col + a.width >= b.col + b.width;
}

export function combine(spans: Span[], selection: Span): Span[] | null {
  if (!validSpan(selection)) return null;
  for (const s of spans) {
    if (intersects(s, selection) && (!covers(selection, s) || covers(s, selection))) return null;
  }
  return [...spans.filter(s => !covers(selection, s)), selection];
}

// Half-open intervals make insertions on the outer boundary unambiguous.
// Keep a one-cell result until any displaced text has been transferred.
export function reshape(span: Span, { axis, at, delta }: ShapeChange): Span | null {
  const size = axis === "row" ? "height" : "width";
  const start = span[axis], end = start + span[size];
  if (delta > 0) {
    if (at <= start) return { ...span, [axis]: start + delta };
    return at < end ? { ...span, [size]: span[size] + delta } : span;
  }
  const shift = (pos: number) => pos <= at ? pos : Math.max(at, pos + delta);
  const length = shift(end) - shift(start);
  if (!length) return null;
  return { ...span, [axis]: shift(start), [size]: length };
}

export function changeLayout(layout: Layout | undefined, change: ShapeChange) {
  if (!layout || change.axis === "row") return layout;
  const { at, delta } = change;
  const widths = layout.widths.slice(), modes = layout.modes.slice();
  const added = Math.max(0, delta), removed = Math.max(0, -delta);
  widths.splice(at, removed, ...Array<number>(added).fill(80));
  modes.splice(at, removed, ...Array<Mode>(added).fill("auto"));
  return widths.length ? { ...layout, widths, modes } : undefined;
}

export function stack(values: string[]) {
  return values.map(v => v.trim()).filter(Boolean).join("<br>");
}

// Preserve escaped pipes, including Obsidian links with aliases.
export function rowValues(line: string) {
  const values: string[] = [];
  let start = 0, escaped = false;
  for (let i = 0; i < line.length; i++) {
    if (!escaped && line[i] === "|") {
      if (start || line.slice(0, i).trim()) values.push(line.slice(start, i).trim());
      start = i + 1;
    }
    escaped = line[i] === "\\" && !escaped;
  }
  if (line.slice(start).trim()) values.push(line.slice(start).trim());
  return values;
}

export function gridAt(lines: string[], line: number) {
  const grid = [rowValues(lines[line])];
  for (let i = line + 2; i < lines.length && lines[i].includes("|"); i++) {
    const row = rowValues(lines[i]);
    if (row.length !== grid[0].length) break;
    grid.push(row);
  }
  return grid;
}

export function safeSpan(grid: string[][], span: Span) {
  const { row, col, height, width } = span;
  if (!validSpan(span) || row + height > grid.length || col + width > grid[0].length) return false;
  for (let r = row; r < row + height; r++) {
    for (let c = col; c < col + width; c++) {
      if ((r !== row || c !== col) && grid[r][c] !== "") return false;
    }
  }
  return true;
}

export function signature(grid: string[][], span: Span) {
  const text = grid[span.row][span.col];
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return [grid.length, grid[0].length, hash >>> 0].join("-");
}

export interface SavedSpan extends Span { signature: string }

export function stamp(grid: string[][], spans: Span[]): SavedSpan[] {
  return spans.filter(s => safeSpan(grid, s)).map(s => ({ ...s, signature: signature(grid, s) }));
}

export function verified(grid: string[][], spans: SavedSpan[]) {
  return spans.filter(s => safeSpan(grid, s) && s.signature === signature(grid, s));
}
