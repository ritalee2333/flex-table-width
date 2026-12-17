import { Notice, type Plugin } from "obsidian";
import { t } from "./i18n.ts";
import { isLayout, type Layout } from "./layout.ts";

type Files = Record<string, Record<string, Layout>>;

function dict<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export class LayoutStore {
  private readonly files: Files = dict();
  private pending: Promise<void> = Promise.resolve();

  constructor(private plugin: Plugin) {}

  async load() {
    const data: unknown = await this.plugin.loadData();
    if (data == null) return;
    if (!isRecord(data) || data.version !== 1 || !isRecord(data.files)) {
      throw new Error("Flex Table Width: unrecognized settings format");
    }
    let invalid = 0;
    for (const [path, tables] of Object.entries(data.files)) {
      if (!isRecord(tables)) {
        invalid++;
        continue;
      }
      for (const [key, layout] of Object.entries(tables)) {
        if (isLayout(layout)) (this.files[path] ??= dict())[key] = layout;
        else invalid++;
      }
    }
    if (invalid) new Notice(t.skippedInvalid(invalid));
  }

  get(path: string, key: string) {
    return this.files[path]?.[key];
  }

  set(path: string, key: string, value: Layout | null) {
    if (value) {
      (this.files[path] ??= dict())[key] = value;
    } else if (this.files[path]) {
      delete this.files[path][key];
      if (!Object.keys(this.files[path]).length) delete this.files[path];
    }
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
      .then(() => this.plugin.saveData({ version: 1, files: this.files }))
      .catch(cause => {
        console.error("Flex Table Width: failed to save table widths", cause);
        new Notice(t.saveFailed);
      });
  }
}
