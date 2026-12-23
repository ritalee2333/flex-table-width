import { test } from "node:test";
import assert from "node:assert/strict";
import { changeLayout, combine, gridAt, reshape, rowValues, safeSpan, stack, stamp, validSpan, verified } from "../src/merge.ts";

const body = { row: 1, col: 0, width: 2, height: 2 };
const header = { ...body, row: 0, height: 1 };
const grid = [["项目", "", "备注"], ["甲<br>乙", "", "记录"], ["", "", "备注"]];

test("headers only span columns, body rectangles stay within the grid", () => {
  assert.ok(safeSpan(grid, header));
  assert.ok(safeSpan(grid, body));
  for (const change of [{row: 0}, {row: -1}, {width: 0}, {height: 3}, {col: 1.5}, {width: Infinity}]) {
    assert.equal(safeSpan(grid, {...body, ...change}), false);
  }
  assert.equal(validSpan({...body, height: 1, width: 1}), false);
});

test("remerge consumes complete spans and preserves unrelated spans", () => {
  const area = { ...body, width: 3 };
  assert.deepEqual(combine([body, header], area), [header, area]);
  assert.equal(combine([body], body), null);
  assert.equal(combine([body], {...body, col: 1}), null);
  assert.equal(combine([header], {...body, row: 0}), null);
});

test("stack preserves source syntax, duplicates and embedded line breaks", () => {
  const cells = rowValues("| **甲** | [[页\\|别名]] | ![[图.png]] |  | 甲<br>乙 | **甲** |");
  assert.equal(stack(cells), "**甲**<br>[[页\\|别名]]<br>![[图.png]]<br>甲<br>乙<br>**甲**");
  assert.equal(stack(["", "  "]), "");
  assert.deepEqual(rowValues("A | B | C"), ["A","B","C"]);
  assert.deepEqual(rowValues("| | | |"), ["","",""]);
});

test("normalize padding while excluding alignment and following prose", () => {
  const rows = gridAt(["heading", "| A | B |","| :-- | --: |","| x | y |","","other"],1);
  assert.deepEqual(rows,[["A","B"],["x","y"]]);
});

test("invalidated ranges never hide independent content", () => {
  const saved = stamp(grid, [header,body]);
  assert.deepEqual(verified(grid,saved),saved);
  for (const [r,c] of [[1,1],[2,0],[2,1],[1,0]]) {
    const modified = structuredClone(grid);
    modified[r][c] = "new";
    assert.deepEqual(verified(modified,saved),[saved[0]]);
  }
  assert.deepEqual(verified(grid.slice(0,2),saved),[]);
});

for (const [axis,size] of [["row","height"],["col","width"]]) {
  test(axis+" insertion expands inside and shifts before the span", () => {
    const insert = at => reshape(body,{axis,at,delta:1});
    assert.deepEqual(insert(body[axis]),{...body,[axis]:body[axis]+1});
    assert.deepEqual(insert(body[axis]+1),{...body,[size]:3});
    assert.deepEqual(insert(body[axis]+2),body);
  });
  test(axis+" deletion shrinks, shifts, or removes the span", () => {
    const span = {...body,[axis]:3};
    const remove = (at,delta=-1) => reshape(span,{axis,at,delta});
    assert.deepEqual(remove(0),{...span,[axis]:2});
    assert.deepEqual(remove(3),{...span,[size]:1});
    assert.deepEqual(remove(2,-2),{...span,[axis]:2,[size]:1});
    assert.equal(remove(3,-2),null);
    assert.deepEqual(remove(5),span);
  });
}

test("inserting and removing a column preserves previous width modes", () => {
  const layout = { widths:[100,120],modes:["fit","manual"],size:"fixed" };
  const wider = changeLayout(layout,{axis:"col",at:1,delta:1});
  assert.deepEqual(wider.modes,["fit","auto","manual"]);
  assert.deepEqual(changeLayout(wider,{axis:"col",at:1,delta:-1}),layout);
  assert.equal(changeLayout(layout,{axis:"row",at:1,delta:1}),layout);
});
