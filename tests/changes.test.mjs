import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { changes } from "../src/changes.ts";
import { tableIds } from "../src/identity.ts";
import { gridAt, stamp } from "../src/merge.ts";

const sample = "| A | B |\n| --- | --- |\n| x |   |\n| y | z |";
const pair = sample + "\n\n" + sample;
const keys = [...tableIds(pair).values()];
const range = { row: 1, col: 0, width: 2, height: 1 };
const spans = stamp(gridAt(sample.split("\n"), 0), [range]);
const layout = { widths: [80, 90], modes: ["manual", "auto"], size: "fixed" };
const first = { layout, spans };
const second = { layout: { ...layout, widths: [100, 120] }, spans: [] };
const tables = { [keys[0]]: first, [keys[1]]: second };
const tx = (doc, edit) => EditorState.create({doc}).update({changes: edit});

test("header rename moves existing entries without overwriting the second table", () => {
  const tr = tx(pair, {from:2, to:3, insert:"renamed"});
  const [newKey, otherKey] = tableIds(tr.newDoc.toString()).values();
  const {before,after} = changes(tr,tables);
  assert.deepEqual(after[newKey], first);
  assert.deepEqual(after[otherKey], second);
  assert.equal(after[keys[1]], undefined);
  assert.deepEqual(before[keys[0]], first);
  assert.deepEqual(before[keys[1]], second);
});

test("inserting a duplicate before two equal headers preserves both identities", () => {
  const tr = tx(pair,{from:0,insert:sample+"\n\n"});
  const [a,b,c] = tableIds(tr.newDoc.toString()).values();
  const {after} = changes(tr,tables);
  assert.equal(after[a],undefined);
  assert.deepEqual(after[b],first);
  assert.deepEqual(after[c],second);
});

test("pure split has a reversible state change and leaves widths intact", () => {
  const tr = EditorState.create({doc:pair}).update({});
  const {before,after} = changes(tr,tables,{line:0,spans:[]});
  assert.equal(tr.docChanged,false);
  assert.deepEqual(before[keys[0]], first);
  assert.deepEqual(after[keys[0]],{layout,spans:[]});
  assert.equal(Object.keys(after).length,1);
});

test("new contents in a covered cell clear only the unsafe range", () => {
  const tr = tx(pair,{from:pair.indexOf("   |")+1,insert:"external"});
  const {after} = changes(tr,tables);
  assert.deepEqual(after,{[keys[0]]:{layout,spans:[]}});
});

test("text edits and inserting a paragraph before the note do not move unrelated widths", () => {
  assert.equal(changes(tx(pair,{from:0,insert:"Title\n\n"}),tables),undefined);
  const {after} = changes(tx(pair,{from:pair.indexOf("x"),insert:"new"}),tables);
  assert.equal(after[keys[0]].spans.length,1);
  assert.deepEqual(after[keys[0]].layout,layout);
  assert.equal(Object.keys(after).length,1);
});

test("editor insertion in a body range shifts it without affecting another table", () => {
  const tr = tx(pair,{from:pair.indexOf("| x"),insert:"| a | b |\n"});
  const {after} = changes(tr,tables,{line:0,change:{axis:"row",at:1,delta:1}});
  assert.equal(after[keys[0]].spans[0].row,2);
  assert.equal(Object.keys(after).length,1);
});
