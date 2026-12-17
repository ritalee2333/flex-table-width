import { MIN_WIDTH, type Limits } from "./layout.ts";

export function availableWidth(container: HTMLElement): number {
  const css = container.win.getComputedStyle(container);
  return Math.floor(container.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
}

export function nativeWidths(table: HTMLTableElement): number[] {
  return Array.from(table.rows[0].cells, cell => cell.getBoundingClientRect().width);
}

function createProbe(table: HTMLTableElement): HTMLTableElement {
  const copy = table.cloneNode(true) as HTMLTableElement;
  copy.removeClass("ftw-sized");
  copy.addClass("ftw-probe");
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.querySelectorAll("colgroup, .table-col-drag-handle, .table-row-drag-handle").forEach(el => el.remove());
  copy.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
  // Keep the dimensions of media without reloading embeds or duplicating frames.
  const media = "img, iframe, video, audio, object, canvas";
  const originals = table.querySelectorAll(media);
  copy.querySelectorAll(media).forEach((el, i) => {
    const box = originals[i].getBoundingClientRect();
    const placeholder = table.ownerDocument.createElement("span");
    placeholder.style.cssText = `display:inline-block;width:${box.width}px;height:${box.height}px`;
    el.replaceWith(placeholder);
  });
  // While editing, the rendered wrapper is hidden next to a Markdown source editor.
  copy.querySelectorAll<HTMLElement>(".table-cell-wrapper").forEach(wrapper => {
    wrapper.style.removeProperty("display");
    wrapper.parentElement?.querySelector(":scope > .cm-editor")?.remove();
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
        if (active[i]) cell.style.setProperty("width", mid[i] + "px", "important");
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
      row.forEach((cell, i) => cell.style.setProperty("width", widths[i] + "px", "important"));
    }
    const heights = rows.map(row => row.map(cell => cell.offsetHeight));
    const sameLines = floors(rows, widths, heights);
    const sameHeight = floors(rows, sameLines, heights, heights.map(row => Math.max(...row)));
    return limits.map(({ fit }, i) => ({ fit, sameLines: sameLines[i], sameHeight: sameHeight[i] }));
  } finally {
    probe.remove();
  }
}
