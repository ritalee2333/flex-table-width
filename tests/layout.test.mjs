import test from "node:test";
import assert from "node:assert/strict";
import { initial, isLayout, MIN_WIDTH, resetColumn, resizeColumn, resizeTable, restore, total } from "../src/layout.ts";
import { tableIds } from "../src/identity.ts";

function limits(base, free = [], rowFree = []) {
  return base.widths.map((w, i) => ({
    fit: w + 20,
    sameLines: w - (free[i] ?? 0),
    sameHeight: w - (rowFree[i] ?? free[i] ?? 0)
  }));
}

function close(a, b) {
  assert.ok(Math.abs(a - b) < 0.00001, `${a} differs from ${b}`);
}

test("fit a four-character label without wrapping a tight second column", () => {
  const base = initial([71, 149, 381]);
  const fit = resizeColumn(base, 0, 83, limits(base, [0, 0, 15]), "fit");
  assert.deepEqual(fit.widths, [83, 149, 369]);
  assert.deepEqual(fit.modes, ["fit", "auto", "auto"]);
  const next = resizeColumn(fit, 1, 177, limits(fit));
  assert.deepEqual(next.widths, [83, 177, 341]);
  assert.deepEqual(base.widths, [71, 149, 381]);
});

test("take the largest slack first, and use more than one donor as needed", () => {
  const base = initial([80, 150, 200, 100, 250, 120]);
  const next = resizeColumn(base, 0, 110, limits(base, [0, 0, 20, 3, 15, 0]));
  assert.deepEqual(next.widths, [110, 150, 180, 100, 240, 120]);
});

test("same row height comes before a wider column that would grow the row", () => {
  const base = initial([80, 150, 380]);
  const next = resizeColumn(base, 0, 110, limits(base, [0, 0, 4], [0, 40, 4]));
  assert.deepEqual(next.widths, [110, 124, 376]);
});

test("allow wrapping when there is no slack and stop at the minimum", () => {
  const base = initial([80, 90, 240]);
  assert.deepEqual(resizeColumn(base, 0, 120, limits(base)).widths, [120, 90, 200]);
  assert.deepEqual(resizeColumn(base, 0, 5000, limits(base)).widths, [330, 40, 40]);
});

test("preserve the left of the dragged column and prefer automatic columns", () => {
  const base = initial([300, 80, 200, 120]);
  base.modes[2] = "manual";
  const spare = limits(base, [200, 20, 90, 5]);
  assert.deepEqual(resizeColumn(base, 1, 110, spare).widths, [300, 110, 200, 90]);
  assert.deepEqual(resizeColumn(base, 1, 20, spare).widths, [300, 40, 200, 160]);
  assert.deepEqual(resizeColumn(base, 1, 175, spare).widths, [300, 175, 185, 40]);
});

test("outer edge resizes the table with a hard upper limit", () => {
  const base = initial([80, 200, 200]);
  base.modes[0] = "fit";
  assert.deepEqual(resizeTable(base, 800, 600).widths, [80, 260, 260]);
  assert.deepEqual(resizeTable(base, 240, 600).widths, [80, 80, 80]);
  assert.deepEqual(resizeTable(base, 0, 600).widths, [40, 40, 40]);
});

test("resizing the pane temporarily constrains even a fully protected table", () => {
  const base = initial([83, 180, 350]);
  base.modes = ["fit", "manual", "manual"];
  assert.deepEqual(restore(base, 90).widths, [30, 30, 30]);
  close(total(restore(base, 380).widths), 380);
  assert.deepEqual(restore(base, 900).widths, base.widths);
  close(total(restore({ ...base, size: "full" }, 900).widths), 900);
});

test("reset removes the last local constraint, but keeps an explicit table width", () => {
  const natural = [60, 120, 210];
  const base = initial([100, 100, 190]);
  base.modes[0] = "manual";
  assert.equal(resetColumn(base, 0, natural, 700), null);
  const reset = resetColumn({ ...base, size: "fixed" }, 0, natural, 700);
  assert.deepEqual(reset.widths, natural);
  assert.deepEqual(reset.modes, ["auto", "auto", "auto"]);
});

test("reject corrupt or incomplete persisted records", () => {
  const base = initial([100, 120]);
  assert.equal(isLayout(base), true);
  for (const record of [null, {}, { ...base, widths: [1, NaN] }, { ...base, widths: [1, 0] },
    { ...base, modes: ["fit"] }, { ...base, modes: ["fit", "other"] }, { ...base, size: "x" }]) {
    assert.equal(isLayout(record), false);
  }
});

test("same headers in one note get distinct stable keys after text or row edits", () => {
  const source = "| 分类 | 说明 |\n| :--- | ----: |\n| 新人 | 说明 |";
  const doc = source + "\n\n" + source;
  const ids = tableIds(doc);
  assert.equal(ids.size, 2);
  assert.notEqual(ids.get(0), ids.get(4));
  const next = tableIds(("# Heading\n\n" + doc.replace("新人", "新员工")).replaceAll("\n", "\r\n"));
  assert.equal(next.get(2), ids.get(0));
  assert.equal(next.get(6), ids.get(4));
  assert.equal(tableIds("分类|说明\n--|--").get(0), ids.get(0));
});

test("repeated multi-column drags conserve width, track the pointer and stay finite", () => {
  let seed = 42;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let k = 0; k < 1200; k++) {
    const base = initial(Array.from({ length: 2 + k % 19 }, () => 40 + random() * 300));
    base.modes = base.modes.map(() => ["manual", "auto", "fit"][Math.floor(random() * 3)]);
    const index = Math.floor(random() * (base.widths.length - 1));
    const target = random() * 1100 - 100;
    const room = base.widths.map(w => random() * (w - MIN_WIDTH));
    const next = resizeColumn(base, index, target, limits(base, room));
    assert.deepEqual(next.widths.slice(0, index), base.widths.slice(0, index));
    close(total(next.widths), total(base.widths));
    assert.ok(next.widths.every(w => w >= MIN_WIDTH - 1e-6));
    const max = total(base.widths.slice(index)) - MIN_WIDTH * (base.widths.length - index - 1);
    close(next.widths[index], Math.min(max, Math.max(target, MIN_WIDTH)));
    const cap = 100 + random() * 800;
    const narrow = restore(next, cap);
    close(total(narrow.widths), Math.min(cap, total(base.widths)));
    assert.ok(narrow.widths.every(w => Number.isFinite(w) && w > 0));
  }
});
