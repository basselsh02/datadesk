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

// ---- The network, the manifest and what other agent sites get ----
import { BridgeActions } from "../bridge/bridge-actions.js";

const network = JSON.parse(readFileSync(new URL("../datadesk.network.json", import.meta.url), "utf8"));
const manifestFile = JSON.parse(readFileSync(new URL("../agent-manifest.json", import.meta.url), "utf8"));
const frontAgent = network.tools.find((tool) => tool.name === "datadesk_assistant");
const partnerUrl = "https://endpoint-primer.pages.dev/endpoint_primer";

test("every published action is a tool of the front agent", () => {
  for (const action of manifestFile.actions.agentTools) {
    assert.equal(frontAgent.tools.includes(`website_${action}`), true, `website_${action} is missing from the agent's tools`);
  }
});

test("the published network keeps the partner rules and names the partner", () => {
  assert.equal(frontAgent.tools.includes(partnerUrl), true);
  assert.match(frontAgent.instructions, /endpoint_primer/);
  assert.match(frontAgent.instructions, /\{partner_rules\}/);
  const shared = network.commondefs.replacement_strings;
  assert.match(shared.partner_rules, /The user declined/);
  assert.match(shared.partner_rules, /website_get_site_state/);
  assert.equal(Object.hasOwn(network, "link_labels"), true);
  assert.equal(network.link_labels[partnerUrl], "Endpoint Primer");
});

test("the manifest allows the partner origin and keeps the policy closed", () => {
  assert.equal(manifestFile.allowed_peers.includes("https://endpoint-primer.pages.dev"), true);
  assert.equal(manifestFile.peer_policy.mode, "closed");
  assert.equal(manifestFile.actions.bridge, "./bridge/action-bridge.html");
});

test("the bridge shares the read-only analyses and nothing else", () => {
  const shared = [];
  BridgeActions.registerActions({ register: (a) => shared.push(a) });
  assert.deepEqual(shared.map((a) => a.name).sort(), ["correlate", "describe_dataset", "get_site_state", "group_summary", "top_rows"]);
  for (const action of shared) {
    assert.equal(action.effect, "read", `${action.name} must be a read`);
    assert.equal(action.availability, "bridge");
    assert.deepEqual(action.callerOrigins, ["*"]);
  }
});

test("a bridge call answers from the sample data, never from a pasted CSV", () => {
  const shared = [];
  BridgeActions.registerActions({ register: (a) => shared.push(a) });
  const byName = (name) => shared.find((a) => a.name === name);
  App.page.loadCsv("private", "g,v\na,1\na,3\n");
  const state = byName("get_site_state").execute();
  assert.equal(state.datasets.some((d) => d.id.startsWith("upload_")), false);
  assert.equal(state.links.endpointPrimer, "https://endpoint-primer.pages.dev/");
  const r = byName("group_summary").execute({ dataset: "coffee_orders", groupBy: "city", metric: "price", aggregate: "mean" });
  assert.equal(r.ok !== false, true);
  assert.equal(r.groups.length, 3);
  assert.equal(byName("correlate").execute({ x: "nope", y: "price" }).ok, false);
});
