import type { EditorView } from "@codemirror/view";
import { Menu, Notice } from "obsidian";
import { editing } from "./history.ts";
import { combine, covers, gridAt, reshape, safeSpan, stack, type ShapeChange, type Span } from "./merge.ts";
import { mergeText } from "./i18n.ts";

interface Cell {
  row: number;
  col: number;
  text: string;
  getAbsoluteOffsets(): { textStart: number; textEnd: number };
}
interface Bounds { minRow: number; maxRow: number; minCol: number; maxCol: number }

// Obsidian has no public table-menu or pre-sort event. Limit these hooks to
// a mounted native widget, and restore exactly the methods we installed.
interface Widget {
  rows: Cell[][];
  colWidths: number[];
  tableEl: HTMLTableElement;
  editor: { cm: EditorView };
  start: number;
  receiveCellFocus(row: number, col: number, ...args: unknown[]): unknown;
  getSelectionBounds(): Bounds | null;
  onContextMenu(cell: Cell, menu: Menu): void;
  sortByColumn(...args: unknown[]): void;
  insertRow(row: number, col: number, copy?: boolean): void;
  removeRow(row: number, col: number): void;
  insertColumn(row: number, col: number, align: string, copy?: boolean): void;
  removeColumn(row: number, col: number): void;
  deleteSelection(direction: number): void;
  getNextCell(cell: Cell, direction: string): Cell | null;
  getCellAbove(cell: Cell): Cell | null;
  getCellBelow(cell: Cell): Cell | null;
}

function asSpan(b: Bounds): Span {
  return { row: b.minRow, col: b.minCol, width: b.maxCol - b.minCol + 1, height: b.maxRow - b.minRow + 1 };
}

function inside(spans: Span[], cell: Pick<Cell, "row" | "col">) {
  return spans.find(s => covers(s, { row: cell.row, col: cell.col, height: 1, width: 1 }));
}

function apply(w: Widget, spans: Span[], area?: Span) {
  const cm = w.editor.cm;
  const doc = cm.state.doc;
  const line = doc.lineAt(w.start).number - 1;
  if (!w.tableEl.isConnected) return new Notice(mergeText.unsafe);
  const grid = gridAt(doc.toString().split("\n"), line);
  if (grid.length !== w.rows.length || grid[0].length !== w.colWidths.length) return new Notice(mergeText.unsafe);
  const changes: { from: number; to: number; insert: string }[] = [];
  if (area) {
    const values: string[] = [];
    for (let r = area.row; r < area.row + area.height; r++) {
      for (let c = area.col; c < area.col + area.width; c++) {
        const cell = w.rows[r]?.[c];
        if (!cell || grid[r]?.[c] !== cell.text.trim()) return new Notice(mergeText.unsafe);
        const { textStart: from, textEnd: to } = cell.getAbsoluteOffsets();
        const value = doc.sliceString(from, to);
        if (value.trim() !== grid[r][c] || /[\r\n]/.test(value)) return new Notice(mergeText.unsafe);
        changes.push({ from, to, insert: "" });
        values.push(value);
        grid[r][c] = "";
      }
    }
    changes[0].insert = grid[area.row][area.col] = stack(values);
  }
  if (!spans.every(s => safeSpan(grid, s))) return new Notice(mergeText.unsafe);
  const edits = changes.filter(c => doc.sliceString(c.from, c.to) !== c.insert);
  editing(cm, { line, spans }, () => cm.dispatch({ changes: edits }));
}

function structural(w: Widget, spans: Span[], change: ShapeChange, run: () => void) {
  const cm = w.editor.cm;
  const line = cm.state.doc.lineAt(w.start).number - 1;
  const { axis, at, delta } = change;
  const transfers: [Cell, string][] = [];
  for (const s of spans) {
    if (delta >= 0 || s[axis] < at || s[axis] >= at - delta || !reshape(s, change)) continue;
    const target = axis === "row" ? w.rows[at - delta]?.[s.col] : w.rows[s.row]?.[at - delta];
    if (!target || target.text.trim()) return new Notice(mergeText.unsafe);
    transfers.push([target, w.rows[s.row][s.col].text]);
  }
  // Obsidian pads Markdown rows using character counts, not pixel widths.
  for (const [cell, text] of transfers) {
    cell.text = text;
    w.colWidths[cell.col] = Math.max(w.colWidths[cell.col], text.length + 2);
  }
  editing(cm, { line, change }, run);
}

// Obsidian may replace the table element while reusing the same widget.
const bindings = new WeakMap<Widget, () => void>();

export function bindWidget(table: HTMLTableElement, current: () => Span[]) {
  type Tile = { widget?: Widget };
  const container = table.closest(".cm-table-widget") as (Element & { cmTile?: Tile; cmView?: Tile }) | null;
  const w = container?.cmTile?.widget ?? container?.cmView?.widget;
  if (!w || w.tableEl !== table || !w.editor?.cm || !Array.isArray(w.rows) || !Array.isArray(w.colWidths)
    || typeof w.onContextMenu !== "function" || typeof w.sortByColumn !== "function"
    || typeof w.getSelectionBounds !== "function" || typeof w.rows[0]?.[0]?.getAbsoluteOffsets !== "function") return;

  bindings.get(w)?.();
  const cleanups: (() => void)[] = [];
  function wrap<K extends keyof Widget>(widget: Widget, key: K, factory: (original: Widget[K]) => Widget[K]) {
    const original = widget[key];
    if (typeof original !== "function") return;
    const method = factory(original);
    widget[key] = method;
    cleanups.push(() => { if (widget[key] === method) widget[key] = original; });
  }

  wrap(w, "onContextMenu", original => (cell, menu) => {
    original.call(w, cell, menu);
    const bounds = w.getSelectionBounds();
    const spans = current();
    const existing = inside(spans, cell);
    const area = bounds && asSpan(bounds);
    const merged = area && covers(area, { row: cell.row, col: cell.col, width: 1, height: 1 }) && combine(spans, area);
    const doc = w.editor.cm.state.doc;
    const commit = (next: Span[], selection?: Span) => {
      if (doc !== w.editor.cm.state.doc || JSON.stringify(spans) !== JSON.stringify(current())) {
        new Notice(mergeText.unsafe);
        return;
      }
      apply(w, next, selection);
    };
    if (merged && area) {
      menu.addItem(item => item.setTitle(mergeText.merge).setIcon("merge").setSection("ftw")
        .onClick(() => commit(merged, area)));
    } else if (existing && (!area || covers(existing, area))) {
      menu.addItem(item => item.setTitle(mergeText.split).setIcon("split").setSection("ftw")
        .onClick(() => commit(spans.filter(s => s !== existing))));
    }
  });

  wrap(w, "sortByColumn", original => (...args) => {
    if (current().some(s => s.row > 0)) {
      new Notice(mergeText.sort);
      return;
    }
    original.apply(w, args);
  });

  let pending: Span[] | undefined;
  const modify = (axis: ShapeChange["axis"], at: number, delta: number, run: () => void) => {
    const spans = current();
    const change = { axis, at, delta };
    pending = spans.flatMap(s => reshape(s, change) ?? []);
    try {
      structural(w, spans, change, run);
    } finally {
      pending = undefined;
    }
  };

  wrap(w, "receiveCellFocus", original => (row, col, ...args) => {
    const cell = w.rows[row]?.[col];
    const s = cell && inside(pending ?? current(), { row, col });
    return original.call(w, s?.row ?? row, s?.col ?? col, ...args);
  });

  wrap(w, "insertRow", original => (...args) => {
    modify("row", args[0], 1, () => original.apply(w, args));
  });
  wrap(w, "insertColumn", original => (...args) => {
    modify("col", args[1], 1, () => original.apply(w, args));
  });
  wrap(w, "removeRow", original => (...args) => {
    modify("row", args[0], -1, () => original.apply(w, args));
  });
  wrap(w, "removeColumn", original => (...args) => {
    modify("col", args[1], -1, () => original.apply(w, args));
  });
  wrap(w, "deleteSelection", original => direction => {
    const b = w.getSelectionBounds();
    const run = () => original.call(w, direction);
    if (!b) return run();
    if (b.minCol === 0 && b.maxCol === w.rows[0].length - 1) modify("row", b.minRow, b.minRow - b.maxRow - 1, run);
    else if (b.minRow === 0 && b.maxRow === w.rows.length - 1) modify("col", b.minCol, b.minCol - b.maxCol - 1, run);
    else run();
  });

  wrap(w, "getNextCell", original => (cell, direction) => {
    const spans = current();
    let next = original.call(w, cell, direction);
    while (next) {
      const s = inside(spans, next);
      if (!s || s.row === next.row && s.col === next.col) break;
      next = original.call(w, next, direction);
    }
    return next;
  });
  for (const key of ["getCellAbove", "getCellBelow"] as const) {
    wrap(w, key, original => cell => {
      const spans = current();
      const origin = inside(spans, cell);
      const from = origin && key === "getCellBelow" ? w.rows[origin.row + origin.height - 1][cell.col] : cell;
      const next = original.call(w, from);
      const target = next && inside(spans, next);
      return target ? w.rows[target.row][target.col] : next;
    });
  }
  const dispose = () => {
    if (bindings.get(w) !== dispose) return;
    for (const cleanup of cleanups) cleanup();
    bindings.delete(w);
  };
  bindings.set(w, dispose);
  return dispose;
}
