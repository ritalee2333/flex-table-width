import type { Span } from "./merge.ts";

export function paint(table: HTMLTableElement, spans: Span[]) {
  const anchors = new Map<HTMLTableCellElement, Span>();
  const hidden = new Set<HTMLTableCellElement>();
  for (const span of spans) {
    const { row, col, height, width } = span;
    if (row + height > table.rows.length || col + width > table.rows[0].cells.length) continue;
    const anchor = table.rows[row].cells[col];
    const covered: HTMLTableCellElement[] = [];
    for (let r = row; r < row + height; r++) {
      for (let c = col; c < col + width; c++) {
        if (r !== row || c !== col) covered.push(table.rows[r].cells[c]);
      }
    }
    if (covered.some(cell => !cell || cell.textContent?.trim() || cell.querySelector("img,video,iframe,input,audio,canvas"))) continue;
    anchors.set(anchor, span);
    for (const cell of covered) hidden.add(cell);
  }
  for (const cell of table.querySelectorAll<HTMLTableCellElement>("[data-ftw-span]")) {
    if (anchors.has(cell)) continue;
    cell.removeAttribute("colspan");
    cell.removeAttribute("rowspan");
    cell.removeAttribute("data-ftw-span");
  }
  for (const cell of table.querySelectorAll<HTMLTableCellElement>("[data-ftw-covered]")) {
    if (!hidden.has(cell)) cell.removeAttribute("data-ftw-covered");
  }
  for (const [cell, span] of anchors) {
    cell.setAttribute("data-ftw-span", "");
    if (span.width > 1) cell.colSpan = span.width;
    else cell.removeAttribute("colspan");
    if (span.height > 1) cell.rowSpan = span.height;
    else cell.removeAttribute("rowspan");
  }
  for (const cell of hidden) cell.setAttribute("data-ftw-covered", "");
}
