import { build } from "esbuild";
import assert from "node:assert/strict";
import test from "node:test";
import { stamp } from "../src/merge.ts";

// Obsidian only publishes types. Supply the two UI exports used by LayoutStore.
const bundle = await build({
  entryPoints: ["src/store.ts"], bundle: true, write: false, format: "esm",
  plugins: [{
    name: "test-obsidian",
    setup(builder) {
      builder.onResolve({filter: /^obsidian$/}, () => ({path:"obsidian", namespace:"test"}));
      builder.onLoad({filter: /.*/, namespace:"test"}, () => ({
        contents: "export class Notice {} export const getLanguage = () => 'en';"
      }));
    }
  }]
});
const { LayoutStore } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const layout = { widths: [100, 120], modes: ["manual", "fit"], size: "fixed" };
const old = {version: 1, files: {"dir/a.md": {key: layout}}};
const spans = stamp([["a","b"],["data",""]], [{row:1,col:0,height:1,width:2}]);

function fixture(initial = old) {
  const backups = new Map();
  const adapter = {exists: async key => backups.has(key), write: async (key, data) => backups.set(key, data)};
  const plugin = {
    app: {vault: {adapter}}, manifest: {dir: ".obsidian/plugins/flex-table-width"},
    loadData: async () => initial,
    saveData: async value => {plugin.saved = structuredClone(value);}
  };
  return { store: new LayoutStore(plugin), adapter, plugin, backups };
}

test("backup v1 before writes, round trip merges, rename, reset and delete", async () => {
  const { store, plugin, backups } = fixture();
  await store.load();
  assert.deepEqual(JSON.parse([...backups.values()][0]),old);
  assert.equal(plugin.saved,undefined);
  assert.deepEqual(store.get("dir/a.md","key"),layout);
  store.patch("dir/a.md",{key:{layout,spans}});
  store.move("dir","renamed");
  await store.pending;
  const next = fixture(plugin.saved);
  await next.store.load();
  assert.equal(next.backups.size,0);
  assert.deepEqual(next.store.get("renamed/a.md","key"),layout);
  next.store.set("renamed/a.md","key",null);
  assert.deepEqual(next.store.spans("renamed/a.md","key"),spans);
  next.store.move("renamed/a.md");
  await next.store.pending;
  assert.deepEqual(Object.keys(next.plugin.saved.files),[]);
});

test("a failed backup or unknown settings version does not write settings", async () => {
  const {store,adapter,plugin} = fixture();
  adapter.write = async () => {throw new Error("read only")};
  await assert.rejects(store.load(),/read only/);
  assert.equal(plugin.saved,undefined);
  await assert.rejects(fixture({version:3,files:{}}).store.load(),/unrecognized/);
});

test("discard overlapping saved spans without losing valid widths", async () => {
  const {store} = fixture({version:2,files:{"a.md":{key:{layout,spans:[...spans,...spans]}}}});
  await store.load();
  assert.deepEqual(store.get("a.md","key"),layout);
  assert.deepEqual(store.spans("a.md","key"),[]);
});
