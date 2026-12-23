import { MIN_WIDTH, type Limits } from "./layout.ts";

export function availableWidth(container: HTMLElement): number {
  const css = container.win.getComputedStyle(container);
  return Math.floor(container.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
}

export function nativeWidths(table: HTMLTableElement): number[] {
  const header = table.rows[0];
  const spans = Array.from(header.cells).filter(cell => cell.colSpan > 1);
  if (!spans.length) return Array.from(header.cells, cell => cell.getBoundingClientRect().width);
  const measured = createProbe(table, true);
  try {
    return Array.from(measured.rows[0].cells, cell => cell.getBoundingClientRect().width);
  } finally {
    measured.remove();
  }
}

function createProbe(table: HTMLTableElement, natural = false): HTMLTableElement {
  const copy = table.cloneNode(true) as HTMLTableElement;
  copy.removeClass("ftw-sized");
  if (natural) {
    copy.addClass("ftw-natural");
    copy.style.position = "absolute";
    copy.style.visibility = "hidden";
  } else copy.addClass("ftw-probe");
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.querySelectorAll("colgroup, .table-col-drag-handle, .table-row-drag-handle").forEach(el => el.remove());
  copy.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
  // Keep the dimensions of media without reloading embeds or duplicating frames.
  const media = "img, iframe, video, audio, object, canvas";
  const originals = table.querySelectorAll(media);
  copy.querySelectorAll(media).forEach((el, i) => {
    const box = originals[i].getBoundingClientRect();
    const placeholder = copy.createSpan({ cls: "ftw-media" });
    placeholder.style.width = `${box.width}px`;
    placeholder.style.height = `${box.height}px`;
    el.replaceWith(placeholder);
  });
  // While editing, the rendered wrapper is hidden next to a Markdown source editor.
  copy.querySelectorAll<HTMLElement>(".table-cell-wrapper").forEach(wrapper => {
    wrapper.style.removeProperty("display");
    wrapper.parentElement?.querySelector(":scope > .cm-editor")?.remove();
  });
  copy.querySelectorAll("[data-ftw-span][colspan]").forEach(cell => cell.replaceChildren());
  copy.querySelectorAll("[data-ftw-covered]").forEach(cell => cell.removeAttribute("data-ftw-covered"));
  copy.querySelectorAll("[data-ftw-span]").forEach(cell => {
    cell.removeAttribute("rowspan");
    cell.removeAttribute("colspan");
  });
  table.parentElement!.appendChild(copy);
  return copy;
}

// Test all columns in parallel. No layout probes run in pointermove.
function floors(
  rows: HTMLTableCellElement[][],
  widths: number[],
  heights: number[][],
  maxHeights?: number[]
): number[] {
  const low = widths.map(() => MIN_WIDTH - 1);
  const high = widths.map(Math.ceil);
  while (high.some((end, i) => end - low[i] > 1)) {
    const mid = high.map((end, i) => Math.floor((end + low[i]) / 2));
    const active = mid.map((w, i) => w > low[i]);
    for (const row of rows) {
      row.forEach((cell, i) => {
        if (active[i]) cell.style.width = mid[i] + "px";
      });
    }
    mid.forEach((width, i) => {
      if (!active[i]) return;
      const wraps = rows.some((row, r) => row[i].offsetHeight > (maxHeights?.[r] ?? heights[r][i]));
      (wraps ? low : high)[i] = width;
    });
  }
  return high;
}

export function measure(table: HTMLTableElement, widths: number[], fitOnly = false): Limits[] {
  const probe = createProbe(table);
  try {
    const rows = Array.from(probe.rows, row => Array.from(row.cells));
    const limits = widths.map((width, i) => {
      let fit = MIN_WIDTH;
      for (const row of rows) fit = Math.max(fit, Math.ceil(row[i].getBoundingClientRect().width) + 1);
      return { fit, sameLines: width, sameHeight: width };
    });
    if (fitOnly) return limits;

    for (const row of rows) {
      row.forEach((cell, i) => {
        cell.style.width = widths[i] + "px";
      });
    }
    const heights = rows.map(row => row.map(cell => cell.offsetHeight));
    const sameLines = floors(rows, widths, heights);
    const sameHeight = floors(rows, sameLines, heights, heights.map(row => Math.max(...row)));
    return limits.map(({ fit }, i) => ({ fit, sameLines: sameLines[i], sameHeight: sameHeight[i] }));
  } finally {
    probe.remove();
  }
}
