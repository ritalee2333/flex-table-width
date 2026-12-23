import type { Transaction, Text } from "@codemirror/state";
import type { Tables, TableData } from "./store.ts";
import { tableIds } from "./identity.ts";
import { changeLayout, gridAt, reshape, stamp, verified, type ShapeChange, type Span } from "./merge.ts";

type Patch = Record<string, TableData | undefined>;
export interface Delta { before: Patch; after: Patch }
export type Intent = { line: number; spans: Span[] } | { line: number; change: ShapeChange };

function documentTables(doc: Text) {
  const source = doc.toString();
  return { lines: source.split("\n"), ids: tableIds(source) };
}

// Move keys as a batch: renaming one header can renumber other tables in both groups.
export function changes(tr: Transaction, data: Tables, intent?: Intent): Delta | undefined {
  const old = documentTables(tr.startState.doc);
  const next = tr.docChanged ? documentTables(tr.newDoc) : old;
  const before: Patch = {}, after: Patch = {};
  const affected = new Set<string>();
  const mapped = new Map<string, TableData>();
  for (const [line, key] of old.ids) {
    const entry = data[key];
    const op = intent?.line === line ? intent : undefined;
    if (!entry && !op) continue;
    const from = tr.startState.doc.line(line + 1).from;
    // A block inserted immediately before a header shifts even identical headers.
    const mappedLine = tr.newDoc.lineAt(tr.changes.mapPos(from, -1)).number - 1;
    const right = tr.newDoc.lineAt(tr.changes.mapPos(from, 1)).number - 1;
    const addedBefore = !op && right > mappedLine && tr.newDoc.lines > tr.startState.doc.lines
      && tr.newDoc.line(right + 1).text === old.lines[line];
    const target = addedBefore ? right : mappedLine;
    const newKey = next.ids.get(target);
    affected.add(key);
    if (!newKey) continue;
    affected.add(newKey);
    if (!op && key === newKey && !entry?.spans.length) {
      mapped.set(key, entry);
      continue;
    }
    const grid = gridAt(next.lines, target);
    let layout = entry?.layout;
    let spans: Span[] = entry?.spans ?? [];
    if (op && "spans" in op) {
      spans = op.spans;
    } else if (op && "change" in op) {
      spans = spans.flatMap(span => reshape(span, op.change) ?? []);
      layout = changeLayout(layout, op.change);
    } else if (entry?.spans.length) {
      const prev = gridAt(old.lines, line);
      // A second pane can receive the text after the first pane applied the metadata.
      spans = entry.spans.filter(s => verified(prev, [s]).length || verified(grid, [s]).length);
      if (prev.length !== grid.length || prev[0].length !== grid[0].length) spans = verified(grid, entry.spans);
    }
    if (layout && layout.widths.length !== grid[0].length) layout = undefined;
    const saved = stamp(grid, spans);
    if (layout || saved.length) mapped.set(newKey, { layout, spans: saved });
  }
  for (const key of affected) {
    const value = mapped.get(key);
    if (JSON.stringify(data[key]) === JSON.stringify(value)) continue;
    before[key] = data[key];
    after[key] = value;
  }
  return Object.keys(before).length ? { before, after } : undefined;
}
