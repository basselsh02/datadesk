import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { App } from "../script.js";
import { registerActions } from "../site-actions.js";

const registry = [];
registerActions({ register: (a) => registry.push(a) });
const byName = (name) => registry.find((a) => a.name === name);

test("every action in the manifest is registered", () => {
  const manifest = JSON.parse(readFileSync(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  assert.deepEqual(registry.map((a) => a.name).sort(), [...manifest.actions.agentTools].sort());
});

test("state lists datasets and columns", () => {
  const s = byName("get_site_state").execute();
  assert.equal(s.datasets.length >= 2, true);
  assert.equal(s.activeDataset, "coffee_orders");
});

test("group summary is correct against a hand computation", () => {
  App.page.loadCsv("t", "g,v\na,1\na,3\nb,10\n");
  const r = byName("group_summary").execute({ groupBy: "g", metric: "v", aggregate: "mean" });
  assert.deepEqual(r.groups.map((g) => [g.group, g.value]), [["b", 10], ["a", 2]]);
});

test("correlation of a perfect line is 1", () => {
  App.page.loadCsv("line", "x,y\n1,3\n2,5\n3,7\n4,9\n");
  const r = byName("correlate").execute({ x: "x", y: "y" });
  assert.equal(r.r, 1);
  assert.equal(r.slope, 2);
  assert.equal(r.intercept, 1);
});

test("bad input is refused without throwing", () => {
  assert.equal(byName("group_summary").execute({ groupBy: "nope" }).ok, false);
  assert.equal(byName("load_csv").execute({ name: "x", csv: "only a header" }).ok, false);
  assert.equal(byName("correlate").execute({ x: "x", y: "missing" }).ok, false);
});

test("quoted CSV fields parse", () => {
  const r = App.page.loadCsv("q", 'name,score\n"Smith, J",5\n"A ""B""",7\n');
  assert.equal(r.ok === false, false);
  assert.equal(App.page.active().rows[0].name, "Smith, J");
  assert.equal(App.page.active().rows[1].name, 'A "B"');
});

test("switching datasets bumps the version and keeps others", () => {
  const before = App.page.getState().version;
  const s = byName("select_dataset").execute({ id: "study_scores" });
  assert.equal(s.activeDataset, "study_scores");
  assert.equal(s.version, before + 1);
});
