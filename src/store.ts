import { Notice, type Plugin } from "obsidian";
import { t } from "./i18n.ts";
import { isLayout, type Layout } from "./layout.ts";

type Files = Record<string, Record<string, Layout>>;

export class LayoutStore {
  private readonly files: Files = Object.create(null);
  private pending: Promise<void> = Promise.resolve();

  constructor(private plugin: Plugin) {}

  async load() {
    const data = await this.plugin.loadData();
    if (data == null) return;
    if (data.version !== 1 || !data.files || typeof data.files !== "object") {
      throw new Error("Flex Table Width: unrecognized settings format");
    }
    let invalid = 0;
    for (const [path, tables] of Object.entries(data.files as Files)) {
      if (!tables || typeof tables !== "object") {
        invalid++;
        continue;
      }
      for (const [key, layout] of Object.entries(tables)) {
        if (isLayout(layout)) (this.files[path] ??= Object.create(null))[key] = layout;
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
      (this.files[path] ??= Object.create(null))[key] = value;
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
