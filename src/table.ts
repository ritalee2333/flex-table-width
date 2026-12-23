import { Menu } from "obsidian";
import { t } from "./i18n.ts";
import { initial, resetColumn, resizeColumn, resizeTable, restore, total, type Layout, type Limits } from "./layout.ts";
import { availableWidth, measure, nativeWidths } from "./measure.ts";
import type { LayoutStore } from "./store.ts";

const EDGE = 5;

interface Drag {
  id: number;
  index: number;
  start: number;
  base: Layout;
  events: AbortController;
  limits?: Limits[];
  frame?: number;
  moved: boolean;
}

export class TableController {
  private readonly events = new AbortController();
  private readonly observer: ResizeObserver;
  private guide?: HTMLElement;
  private group?: HTMLTableColElement;
  private current?: Layout;
  private drag?: Drag;
  private capacity = 0;
  private resizeFrame?: number;
  private renderedText?: string;

  constructor(
    readonly table: HTMLTableElement,
    private container: HTMLElement,
    public path: string,
    readonly key: string,
    private store: LayoutStore,
    private notify: (self: TableController) => void
  ) {
    const opts = { capture: true, signal: this.events.signal };
    table.addEventListener("pointermove", this.hover, opts);
    table.addEventListener("pointerleave", this.leave, opts);
    table.addEventListener("pointerdown", this.start, opts);
    table.addEventListener("dblclick", this.doubleClick, opts);
    table.addEventListener("contextmenu", this.menu, opts);
    table.addEventListener("mousedown", this.blockEdit, opts);
    table.addEventListener("click", this.blockEdit, opts);
    table.win.addEventListener("scroll", this.leave, opts);
    // Writing inside a ResizeObserver can recursively resize the note and its parents.
    this.observer = new ResizeObserver(() => {
      if (this.resizeFrame !== undefined || availableWidth(container) === this.capacity) return;
      this.resizeFrame = table.win.requestAnimationFrame(() => {
        this.resizeFrame = undefined;
        if (availableWidth(container) === this.capacity) return;
        this.finish();
        this.refresh();
      });
    });
    // Wait for the first observed layout. During reload the plugin CSS may still be loading.
    this.observer.observe(container);
  }

  destroy() {
    this.events.abort();
    this.observer.disconnect();
    if (this.resizeFrame !== undefined) this.table.win.cancelAnimationFrame(this.resizeFrame);
    this.finish();
    this.clear();
  }

  syncEditor() {
    if (!this.current || this.drag) return;
    if (this.group?.parentElement !== this.table || !this.table.hasClass("ftw-sized")
      || (this.current.modes.includes("fit") && this.table.textContent !== this.renderedText)) {
      this.refresh();
    }
  }

  refresh() {
    if (this.drag || !this.table.rows.length) return;
    this.capacity = availableWidth(this.container);
    if (this.capacity < 1) return;
    const saved = this.store.get(this.path, this.key);
    if (!saved || saved.widths.length !== this.table.rows[0].cells.length) {
      this.clear();
      return;
    }
    let state = restore(saved, this.capacity);
    if (state.modes.includes("fit") && !this.table.querySelector(".cm-editor")) {
      const lens = measure(this.table, state.widths, true);
      if (state.modes.some((mode, i) => mode === "fit" && Math.abs(lens[i].fit - state.widths[i]) >= 1)) {
        this.apply(state);
        const limits = measure(this.table, state.widths);
        state.modes.forEach((mode, i) => {
          if (mode === "fit") state = resizeColumn(state, i, limits[i].fit, limits, "fit");
        });
      }
    }
    this.apply(state);
    this.renderedText = state.modes.includes("fit") ? this.table.textContent : undefined;
  }

  private base(): Layout {
    return this.current ?? resizeTable(initial(nativeWidths(this.table)), this.table.getBoundingClientRect().width, this.capacity);
  }

  private apply(state: Layout) {
    const width = total(state.widths);
    if (!this.group || this.group.parentElement !== this.table) {
      this.group = this.table.createEl("colgroup", { cls: "ftw-cols", prepend: true });
      for (let i = 0; i < state.widths.length; i++) this.group.createEl("col");
    }
    const cols = this.group.children;
    state.widths.forEach((value, i) => {
      (cols[i] as HTMLTableColElement).style.width = (100 * value / width) + "%";
    });
    this.table.style.setProperty("--ftw-width", width + "px");
    this.table.addClass("ftw-sized");
    this.current = state;
  }

  private clear() {
    this.group?.remove();
    this.group = undefined;
    this.table.removeClass("ftw-sized");
    this.table.style.removeProperty("--ftw-width");
    this.current = undefined;
    this.renderedText = undefined;
  }

  private commit(value: Layout | null) {
    this.store.set(this.path, this.key, value);
    if (value) {
      this.apply(value);
      this.renderedText = value.modes.includes("fit") ? this.table.textContent : undefined;
    } else this.clear();
    this.notify(this);
  }

  private edge(event: MouseEvent): number {
    if (!this.capacity) return -1;
    const target = event.target as Element;
    if (target.closest(".table-col-drag-handle, .table-row-drag-handle, .table-col-btn, .table-row-btn")) return -1;
    const cell = target.closest("td") ?? target.closest("th");
    if (!cell || cell.closest("table") !== this.table) return -1;
    const box = cell.getBoundingClientRect();
    if (Math.abs(event.clientX - box.right) <= EDGE) return cell.cellIndex + cell.colSpan - 1;
    if (Math.abs(event.clientX - box.left) <= EDGE) return cell.cellIndex - 1;
    return -1;
  }

  private show(index: number) {
    const cell = this.table.rows[0]?.cells[index];
    if (!cell) return;
    const box = this.table.getBoundingClientRect();
    const viewport = this.table.closest(".cm-scroller, .markdown-preview-view")?.getBoundingClientRect();
    const top = Math.max(box.top, viewport?.top ?? 0);
    const bottom = Math.min(box.bottom, viewport?.bottom ?? this.table.win.innerHeight);
    if (!this.guide) {
      this.guide = this.table.ownerDocument.body.createDiv("ftw-guide");
      this.table.addClass("ftw-hover");
    }
    let boundary: Element = this.group?.children[index] ?? cell;
    if (!this.group && (cell.colSpan > 1 || cell.hasAttribute("data-ftw-covered"))) {
      for (const row of this.table.rows) {
        const visible = Array.from(row.cells).find(c => c.cellIndex + c.colSpan - 1 === index && !c.hasAttribute("data-ftw-covered"));
        if (visible) {
          boundary = visible;
          break;
        }
      }
    }
    this.guide.style.left = boundary.getBoundingClientRect().right + "px";
    this.guide.style.top = top + "px";
    this.guide.style.height = Math.max(0, bottom - top) + "px";
  }

  private hover = (e: PointerEvent) => {
    if (this.drag || e.buttons || e.pointerType === "touch") return;
    const index = this.edge(e);
    if (index >= 0) this.show(index);
    else this.leave();
  };

  private leave = () => {
    if (this.drag || !this.guide) return;
    this.guide.remove();
    this.guide = undefined;
    this.table.removeClass("ftw-hover");
  };

  private blockEdit = (e: MouseEvent) => {
    if (!this.drag && this.edge(e) < 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  private start = (e: PointerEvent) => {
    if (e.button !== 0 || this.drag || e.pointerType === "touch") return;
    const index = this.edge(e);
    if (index < 0) return;
    this.blockEdit(e);
    const events = new AbortController();
    this.drag = { id: e.pointerId, index, start: e.clientX, base: this.base(), events, moved: false };
    const win = this.table.win;
    const opts = { signal: events.signal, capture: true };
    win.addEventListener("pointermove", this.move, opts);
    win.addEventListener("pointerup", this.release, opts);
    win.addEventListener("pointercancel", this.cancel, opts);
    win.addEventListener("blur", this.cancel, { signal: events.signal });
    win.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.cancel();
      }
    }, opts);
    if (e.isTrusted) (e.target as Element).setPointerCapture(e.pointerId);
    this.table.ownerDocument.body.addClass("ftw-dragging");
    this.show(index);
  };

  private result(drag: Drag, x: number) {
    const { index, start, base } = drag;
    const delta = x - start;
    if (index === base.widths.length - 1) {
      return resizeTable({ ...base, size: "fixed" }, total(base.widths) + delta, this.capacity);
    }
    drag.limits ??= measure(this.table, base.widths);
    return resizeColumn(base, index, base.widths[index] + delta, drag.limits);
  }

  private move = (e: PointerEvent) => {
    const drag = this.drag;
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.abs(e.clientX - drag.start) < 2 && !drag.moved) return;
    drag.moved = true;
    if (drag.frame !== undefined) this.table.win.cancelAnimationFrame(drag.frame);
    drag.frame = this.table.win.requestAnimationFrame(() => {
      this.apply(this.result(drag, e.clientX));
      this.show(drag.index);
    });
  };

  private release = (event: PointerEvent) => {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    this.finish();
    if (Math.abs(event.clientX - drag.start) >= 2) {
      this.commit(this.result(drag, event.clientX));
    } else if (drag.moved) this.refresh();
  };

  private finish() {
    if (this.drag) {
      if (this.drag.frame !== undefined) this.table.win.cancelAnimationFrame(this.drag.frame);
      this.drag.events.abort();
      this.table.ownerDocument.body.removeClass("ftw-dragging");
      this.drag = undefined;
    }
    this.leave();
  }

  private cancel = () => {
    const wasDragging = !!this.drag;
    this.finish();
    if (wasDragging) this.refresh();
  };

  private doubleClick = (event: MouseEvent) => {
    const index = this.edge(event);
    if (index < 0) return;
    this.blockEdit(event);
    const base = this.base();
    if (index === base.widths.length - 1) {
      this.commit(resizeTable({ ...base, size: "full" }, this.capacity, this.capacity));
    } else {
      const limits = measure(this.table, base.widths);
      this.commit(resizeColumn(base, index, limits[index].fit, limits, "fit"));
    }
    this.leave();
  };

  private menu = (event: MouseEvent) => {
    const index = this.edge(event);
    if (index < 0 || !this.current) return;
    this.blockEdit(event);
    this.leave();
    const menu = new Menu().setUseNativeMenu(false);
    menu.addItem(item => item.setTitle(t.resetColumn).setDisabled(this.current?.modes[index] === "auto").onClick(() => {
      if (this.events.signal.aborted || !this.current) return;
      const base = this.current;
      this.clear();
      this.commit(resetColumn(base, index, nativeWidths(this.table), this.capacity));
    }));
    menu.addItem(item => item.setTitle(t.resetTable).onClick(() => {
      if (!this.events.signal.aborted) this.commit(null);
    }));
    menu.showAtMouseEvent(event);
  };
}
