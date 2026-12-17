import { type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { editorInfoField, editorLivePreviewField, MarkdownRenderChild, Notice, Plugin } from "obsidian";
import { t } from "./i18n.ts";
import { tableIds } from "./identity.ts";
import { LayoutStore } from "./store.ts";
import { TableController } from "./table.ts";

function supported(table: HTMLTableElement): boolean {
  const count = table.tHead?.rows[0]?.cells.length;
  return !!count && !table.querySelector(":scope > colgroup:not(.ftw-cols), [colspan], [rowspan], table")
    && Array.from(table.rows).every(row => row.cells.length === count);
}

export default class FlexTableWidth extends Plugin {
  private store = new LayoutStore(this);
  private mounted = new Set<TableController>();
  private lastPreview?: { source: string; keys: Map<number, string> };

  async onload() {
    try {
      await this.store.load();
    } catch (cause) {
      new Notice(t.loadFailed);
      throw new Error("Flex Table Width: could not load saved widths", { cause });
    }

    this.registerEvent(this.app.vault.on("rename", (file, previous) => {
      this.store.move(previous, file.path);
      for (const controller of this.mounted) {
        if (controller.path === previous || controller.path.startsWith(previous + "/")) {
          controller.path = file.path + controller.path.slice(previous.length);
        }
      }
    }));
    this.registerEvent(this.app.vault.on("delete", file => this.store.move(file.path)));

    this.registerMarkdownPostProcessor((el, context) => {
      const table = el.querySelector<HTMLTableElement>(":scope > table");
      if (!table || !el.hasClass("el-table") || !supported(table)) return;
      const section = context.getSectionInfo(el);
      if (!section || !context.sourcePath) return;
      if (this.lastPreview?.source !== section.text) {
        this.lastPreview = { source: section.text, keys: tableIds(section.text) };
      }
      const key = this.lastPreview.keys.get(section.lineStart);
      if (!key) return;
      const controller = this.attach(table, el, context.sourcePath, key);
      const child = new MarkdownRenderChild(el);
      child.register(() => this.detach(controller));
      context.addChild(child);
    });

    this.registerEditorExtension(ViewPlugin.define(view => new LiveTables(view, this)));
  }

  onunload() {
    for (const controller of this.mounted) this.detach(controller);
  }

  attach(table: HTMLTableElement, container: HTMLElement, path: string, key: string) {
    const controller = new TableController(table, container, path, key, this.store, changed => {
      for (const other of this.mounted) {
        if (other !== changed && other.path === changed.path && other.key === changed.key) other.refresh();
      }
    });
    this.mounted.add(controller);
    return controller;
  }

  detach(controller: TableController) {
    if (this.mounted.delete(controller)) controller.destroy();
  }
}

class LiveTables {
  private tables = new Map<HTMLTableElement, TableController>();
  private observer?: MutationObserver;
  private frame?: number;
  private doc?: EditorView["state"]["doc"];
  private ids = new Map<number, string>();

  constructor(private view: EditorView, private plugin: FlexTableWidth) {
    if (!view.state.field(editorInfoField, false) || view.dom.closest(".cm-table-widget")) return;
    this.observer = new MutationObserver(changes => {
      // Table widgets may be mounted or rebuilt outside a CodeMirror update.
      if (changes.some(change => [...change.addedNodes, ...change.removedNodes].some(node =>
        node.nodeType === 1 && !((node as Element).matches(".ftw-probe, .ftw-cols"))
        && ((change.target as Element).closest(".cm-table-widget")
          || (node as Element).matches(".cm-table-widget") || (node as Element).querySelector(".cm-table-widget"))
      ))) this.schedule();
    });
    this.observer.observe(view.contentDOM, { childList: true, subtree: true });
    this.schedule();
  }

  update(update: ViewUpdate) {
    if (this.observer && (update.docChanged || update.viewportChanged || update.transactions.some(t => t.reconfigured))) {
      this.schedule();
    }
  }

  private schedule() {
    if (this.frame !== undefined) return;
    this.frame = this.view.dom.win.requestAnimationFrame(() => {
      this.frame = undefined;
      this.scan();
    });
  }

  private scan() {
    const { state, contentDOM } = this.view;
    const path = state.field(editorInfoField, false)?.file?.path;
    const found = new Set<HTMLTableElement>();
    if (path && state.field(editorLivePreviewField, false)) {
      const tables = contentDOM.querySelectorAll<HTMLTableElement>(".cm-table-widget > .table-wrapper > table.table-editor:not(.ftw-probe)");
      if (tables.length && this.doc !== state.doc) {
        this.doc = state.doc;
        this.ids = tableIds(state.doc.toString());
      }
      for (const table of tables) {
        const widget = table.closest<HTMLElement>(".cm-table-widget");
        if (!widget || widget.closest(".cm-editor") !== this.view.dom || !supported(table)) continue;
        const line = state.doc.lineAt(this.view.posAtDOM(widget)).number - 1;
        const key = this.ids.get(line);
        if (!key) continue;
        found.add(table);
        const current = this.tables.get(table);
        if (current?.path === path && current.key === key) {
          current.syncEditor();
        } else {
          if (current) this.plugin.detach(current);
          this.tables.set(table, this.plugin.attach(table, widget, path, key));
        }
      }
    }
    for (const [table, current] of this.tables) {
      if (!found.has(table)) {
        this.plugin.detach(current);
        this.tables.delete(table);
      }
    }
  }

  destroy() {
    this.observer?.disconnect();
    if (this.frame !== undefined) this.view.dom.win.cancelAnimationFrame(this.frame);
    for (const controller of this.tables.values()) this.plugin.detach(controller);
    this.tables.clear();
  }
}
