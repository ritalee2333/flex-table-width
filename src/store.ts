import { Notice, type Plugin } from "obsidian";
import { t } from "./i18n.ts";
import { isLayout, type Layout } from "./layout.ts";
import { intersects, validSpan, type SavedSpan, type Span } from "./merge.ts";

export interface TableData {
  layout?: Layout;
  spans: SavedSpan[];
}

export type Tables = Record<string, TableData>;

function dict<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validRanges(list: unknown): list is SavedSpan[] {
  if (!Array.isArray(list)) return false;
  const checked: Span[] = [];
  for (const s of list) {
    if (!isRecord(s) || typeof s.signature !== "string" || !validSpan(s)) return false;
    if (checked.some(other => intersects(other, s))) return false;
    checked.push(s);
  }
  return true;
}

export class LayoutStore {
  private readonly files: Record<string, Tables> = dict();
  private pending: Promise<void> = Promise.resolve();

  constructor(private plugin: Plugin) {}

  async load() {
    const data: unknown = await this.plugin.loadData();
    if (data == null) return;
    if (!isRecord(data) || (data.version !== 1 && data.version !== 2) || !isRecord(data.files)) {
      throw new Error("Flex Table Width: unrecognized settings format");
    }
    if (data.version === 1) {
      const dir = this.plugin.manifest.dir;
      if (!dir) throw new Error("Flex Table Width: missing plugin directory");
      const backup = dir + "/data-v1-backup.json";
      const adapter = this.plugin.app.vault.adapter;
      if (!await adapter.exists(backup)) await adapter.write(backup, JSON.stringify(data));
    }
    let invalid = 0;
    for (const [path, tables] of Object.entries(data.files)) {
      if (!isRecord(tables)) {
        invalid++;
        continue;
      }
      for (const [key, value] of Object.entries(tables)) {
        const entry = data.version === 1 ? { layout: value, spans: [] } : value;
        if (!isRecord(entry)) { invalid++; continue; }
        const layout = isLayout(entry.layout) ? entry.layout : undefined;
        const spans = validRanges(entry.spans) ? entry.spans : [];
        if (entry.layout && !layout || spans !== entry.spans) invalid++;
        if (layout || spans.length) (this.files[path] ??= dict())[key] = { layout, spans };
      }
    }
    if (invalid) new Notice(t.skippedInvalid(invalid));
  }

  entries(path: string): Tables | undefined {
    return this.files[path];
  }

  get(path: string, key: string) {
    return this.files[path]?.[key]?.layout;
  }

  spans(path: string, key: string) {
    return this.files[path]?.[key]?.spans ?? [];
  }

  set(path: string, key: string, value: Layout | null) {
    this.patch(path, { [key]: { layout: value ?? undefined, spans: this.spans(path, key) } });
  }

  patch(path: string, changes: Record<string, TableData | undefined>) {
    const tables = this.files[path] ??= dict();
    for (const [key, data] of Object.entries(changes)) {
      if (data && (data.layout || data.spans.length)) tables[key] = data;
      else delete tables[key];
    }
    if (!Object.keys(tables).length) delete this.files[path];
    this.save();
  }

  move(oldPath: string, newPath?: string) {
    let changed = false;
    for (const path of Object.keys(this.files)) {
      if (path !== oldPath && !path.startsWith(oldPath + "/")) continue;
      if (newPath) this.files[newPath + path.slice(oldPath.length)] = this.files[path];
      delete this.files[path];
      changed = true;
    }
    if (changed) this.save();
  }

  private save() {
    this.pending = this.pending
      .then(() => this.plugin.saveData({ version: 2, files: this.files }))
      .catch(cause => {
        console.error("Flex Table Width: failed to save table settings", cause);
        new Notice(t.saveFailed);
      });
  }
}
