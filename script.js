// DataDesk page script. Everything runs in the browser: sample data, CSV parsing and
// statistics. The page object is exported as App.page so the assistant's actions and the
// page's own buttons use the same functions.

/** Small seeded random generator, so the sample data is the same on every load. */
class Rng {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  next() {
    this.state = (this.state * 1664525 + 1013904223) >>> 0;
    return this.state / 4294967296;
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  normal() {
    const u = Math.max(this.next(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.next());
  }
}

/** The built-in synthetic sample datasets. They are generated, not real measurements. */
class Samples {
  static coffee() {
    const rng = new Rng(7);
    const drinks = { Espresso: 2.5, Americano: 3, Latte: 4, Cappuccino: 3.8, "Cold brew": 4.2 };
    const sizes = { small: 0, medium: 0.6, large: 1.2 };
    const cities = ["Alexandria", "Cairo", "Giza"];
    const rows = [];
    for (let i = 1; i <= 240; i += 1) {
      const drink = rng.pick(Object.keys(drinks));
      const size = rng.pick(Object.keys(sizes));
      const city = rng.pick(cities);
      const price = Math.round((drinks[drink] + sizes[size] + (city === "Cairo" ? 0.4 : 0)) * 100) / 100;
      const hour = 7 + Math.floor(rng.next() * 13);
      const rating = Math.min(5, Math.max(1, Math.round(4 + rng.normal() * 0.8 - (hour > 17 ? 0.3 : 0))));
      rows.push({ order_id: i, city, drink, size, price, hour, rating });
    }
    return rows;
  }

  static study() {
    const rng = new Rng(21);
    const rows = [];
    for (let i = 1; i <= 120; i += 1) {
      const group = rng.pick(["A", "B", "C"]);
      const hours = Math.round((2 + rng.next() * 10) * 10) / 10;
      const sleep = Math.round((5 + rng.next() * 4) * 10) / 10;
      const tests = Math.floor(rng.next() * 8);
      const raw = 28 + hours * 3.6 + tests * 2.2 + (sleep - 7) * 1.5 + rng.normal() * 5;
      rows.push({
        student_id: i,
        group,
        hours_studied: hours,
        sleep_hours: sleep,
        practice_tests: tests,
        exam_score: Math.round(Math.min(100, Math.max(0, raw)) * 10) / 10,
      });
    }
    return rows;
  }
}

/** Parses CSV text and computes statistics. No DOM use, so tests can run it. */
class Stats {
  static MAX_ROWS = 2000;
  static MAX_COLUMNS = 30;

  static parseCsv(text) {
    const records = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const src = String(text).replace(/^\uFEFF/, "");
    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"' && src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else if (ch === '"') {
          quoted = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && src[i + 1] === "\n") {
          i += 1;
        }
        row.push(cell);
        cell = "";
        if (row.some((value) => value.trim() !== "")) {
          records.push(row);
        }
        row = [];
      } else {
        cell += ch;
      }
    }
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) {
      records.push(row);
    }
    return records;
  }

  /** Turn CSV text into {columns, rows}, or {ok: false, reason}. */
  static fromCsv(text) {
    const records = Stats.parseCsv(text);
    if (records.length < 2) {
      return { ok: false, reason: "The CSV needs a header line and at least one data row." };
    }
    const header = records[0].map((name) => name.trim());
    if (header.length > Stats.MAX_COLUMNS) {
      return { ok: false, reason: `At most ${Stats.MAX_COLUMNS} columns are supported.` };
    }
    if (header.some((name) => name === "") || new Set(header).size !== header.length) {
      return { ok: false, reason: "Column names must be non-empty and unique." };
    }
    if (records.length - 1 > Stats.MAX_ROWS) {
      return { ok: false, reason: `At most ${Stats.MAX_ROWS} data rows are supported.` };
    }
    const rows = records.slice(1).map((record) => {
      const out = {};
      header.forEach((name, index) => {
        const raw = (record[index] ?? "").trim();
        const number = raw !== "" && Number.isFinite(Number(raw)) ? Number(raw) : null;
        out[name] = number !== null ? number : raw;
      });
      return out;
    });
    return { ok: true, columns: header, rows };
  }

  static isNumeric(rows, column) {
    const values = rows.map((row) => row[column]).filter((value) => value !== "");
    return values.length > 0 && values.every((value) => typeof value === "number");
  }

  static round(value) {
    return Math.round(value * 1000) / 1000;
  }

  static numbers(rows, column) {
    return rows.map((row) => row[column]).filter((value) => typeof value === "number");
  }

  static mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  static median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  static std(values) {
    if (values.length < 2) {
      return 0;
    }
    const m = Stats.mean(values);
    return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1));
  }

  /** Per-column summary: numeric stats, or distinct counts for text columns. */
  static describe(columns, rows) {
    return columns.map((name) => {
      if (Stats.isNumeric(rows, name)) {
        const values = Stats.numbers(rows, name);
        return {
          column: name,
          type: "number",
          count: values.length,
          mean: Stats.round(Stats.mean(values)),
          median: Stats.round(Stats.median(values)),
          std: Stats.round(Stats.std(values)),
          min: Math.min(...values),
          max: Math.max(...values),
        };
      }
      const counts = new Map();
      for (const row of rows) {
        const key = String(row[name]);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      return {
        column: name,
        type: "text",
        count: rows.length,
        distinct: counts.size,
        topValues: top.map(([value, count]) => ({ value, count })),
      };
    });
  }

  static aggregate(agg, values) {
    if (agg === "count") {
      return values.length;
    }
    if (!values.length) {
      return null;
    }
    const fn = {
      mean: Stats.mean,
      median: Stats.median,
      sum: (v) => v.reduce((s, x) => s + x, 0),
      min: (v) => Math.min(...v),
      max: (v) => Math.max(...v),
    }[agg];
    return Stats.round(fn(values));
  }

  /** A plain word for how strong a Pearson correlation is, on the usual scale. */
  static strength(r) {
    const size = Math.abs(r);
    if (size < 0.2) return "very weak";
    if (size < 0.4) return "weak";
    if (size < 0.6) return "moderate";
    if (size < 0.8) return "strong";
    return "very strong";
  }

  static correlation(xs, ys) {
    const n = xs.length;
    const mx = Stats.mean(xs);
    const my = Stats.mean(ys);
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    for (let i = 0; i < n; i += 1) {
      sxy += (xs[i] - mx) * (ys[i] - my);
      sxx += (xs[i] - mx) ** 2;
      syy += (ys[i] - my) ** 2;
    }
    if (sxx === 0 || syy === 0) {
      return null;
    }
    const slope = sxy / sxx;
    return {
      r: Stats.round(sxy / Math.sqrt(sxx * syy)),
      slope: Stats.round(slope),
      intercept: Stats.round(my - slope * mx),
    };
  }
}

/** The page object: dataset state, operations and rendering. */
class DataDeskPage {
  constructor() {
    this.version = 0;
    this.datasets = new Map();
    this.activeId = null;
    this.lastResult = null;
    this.addDataset("coffee_orders", "Coffee orders (synthetic)", "Synthetic sample: 240 coffee orders across three cities.", Samples.coffee());
    this.addDataset("study_scores", "Study scores (synthetic)", "Synthetic sample: 120 students, study habits and exam scores.", Samples.study());
    this.activeId = "coffee_orders";
  }

  addDataset(id, title, note, rows) {
    const columns = Object.keys(rows[0]);
    this.datasets.set(id, { id, title, note, columns, rows });
  }

  active() {
    return this.datasets.get(this.activeId);
  }

  resolve(datasetId) {
    const id = datasetId || this.activeId;
    const dataset = this.datasets.get(id);
    if (!dataset) {
      return { ok: false, reason: `Unknown dataset "${id}". Known: ${[...this.datasets.keys()].join(", ")}.`, field: "dataset" };
    }
    return { ok: true, dataset };
  }

  datasetIds() {
    return [...this.datasets.keys()];
  }

  getState() {
    const active = this.active();
    return {
      version: this.version,
      activeDataset: this.activeId,
      datasets: [...this.datasets.values()].map((d) => ({
        id: d.id,
        title: d.title,
        note: d.note,
        rows: d.rows.length,
        columns: d.columns.map((name) => ({ name, type: Stats.isNumeric(d.rows, name) ? "number" : "text" })),
      })),
      activePreview: active.rows.slice(0, 5),
      limits: { maxRows: Stats.MAX_ROWS, maxColumns: Stats.MAX_COLUMNS, aggregates: ["count", "mean", "median", "sum", "min", "max"] },
      // Page facts the assistant may quote: this site's own address, the network another
      // agent site calls, and the partner it can ask.
      links: {
        page: "https://basselsh02.github.io/datadesk/",
        network: "https://basselsh02.github.io/datadesk/datadesk",
        endpointPrimer: "https://endpoint-primer.pages.dev/",
      },
      lastResult: this.lastResult,
    };
  }

  selectDataset(id) {
    const found = this.resolve(id);
    if (!found.ok) {
      return found;
    }
    this.activeId = id;
    this.version += 1;
    this.lastResult = null;
    this.render();
    return this.getState();
  }

  loadCsv(name, csv) {
    const title = String(name || "").trim();
    if (!title || title.length > 60) {
      return { ok: false, reason: "Give the dataset a name of 1 to 60 characters.", field: "name" };
    }
    const parsed = Stats.fromCsv(csv);
    if (!parsed.ok) {
      return { ...parsed, field: "csv" };
    }
    let id = `upload_${title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "data"}`;
    while (this.datasets.has(id) && !id.startsWith("upload_x")) {
      if (this.datasets.get(id).uploaded) {
        break;
      }
      id += "_2";
    }
    this.datasets.set(id, {
      id,
      title: `${title} (pasted)`,
      note: "Pasted by the visitor. It stays in this browser tab.",
      columns: parsed.columns,
      rows: parsed.rows,
      uploaded: true,
    });
    this.activeId = id;
    this.version += 1;
    this.lastResult = null;
    this.render();
    return this.getState();
  }

  columnOf(dataset, name, needNumber, field) {
    if (!dataset.columns.includes(name)) {
      return { ok: false, reason: `Unknown column "${name}". Columns: ${dataset.columns.join(", ")}.`, field };
    }
    if (needNumber && !Stats.isNumeric(dataset.rows, name)) {
      return { ok: false, reason: `Column "${name}" is not numeric.`, field };
    }
    return { ok: true };
  }

  describe(datasetId) {
    const found = this.resolve(datasetId);
    if (!found.ok) {
      return found;
    }
    const d = found.dataset;
    const result = { kind: "describe", dataset: d.id, rows: d.rows.length, columns: Stats.describe(d.columns, d.rows) };
    this.lastResult = result;
    this.render();
    return result;
  }

  groupSummary(args) {
    const found = this.resolve(args.dataset);
    if (!found.ok) {
      return found;
    }
    const d = found.dataset;
    const agg = args.aggregate || "mean";
    for (const check of [this.columnOf(d, args.groupBy, false, "groupBy"), agg === "count" ? { ok: true } : this.columnOf(d, args.metric, true, "metric")]) {
      if (!check.ok) {
        return check;
      }
    }
    if (!["count", "mean", "median", "sum", "min", "max"].includes(agg)) {
      return { ok: false, reason: `Unknown aggregate "${agg}".`, field: "aggregate" };
    }
    const groups = new Map();
    for (const row of d.rows) {
      const key = String(row[args.groupBy]);
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      if (agg === "count") {
        groups.get(key).push(1);
      } else if (typeof row[args.metric] === "number") {
        groups.get(key).push(row[args.metric]);
      }
    }
    const table = [...groups.entries()]
      .map(([group, values]) => ({ group, rows: values.length, value: Stats.aggregate(agg, values) }))
      .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity))
      .slice(0, 50);
    const result = { kind: "group_summary", dataset: d.id, groupBy: args.groupBy, metric: agg === "count" ? null : args.metric, aggregate: agg, groups: table };
    this.lastResult = result;
    this.render();
    return result;
  }

  correlate(args) {
    const found = this.resolve(args.dataset);
    if (!found.ok) {
      return found;
    }
    const d = found.dataset;
    for (const check of [this.columnOf(d, args.x, true, "x"), this.columnOf(d, args.y, true, "y")]) {
      if (!check.ok) {
        return check;
      }
    }
    const pairs = d.rows.filter((row) => typeof row[args.x] === "number" && typeof row[args.y] === "number");
    if (pairs.length < 3) {
      return { ok: false, reason: "Need at least 3 rows with both values.", field: "x" };
    }
    const fit = Stats.correlation(pairs.map((r) => r[args.x]), pairs.map((r) => r[args.y]));
    if (!fit) {
      return { ok: false, reason: "One of the columns has no variation, so no correlation exists.", field: "x" };
    }
    const result = { kind: "correlation", dataset: d.id, x: args.x, y: args.y, rows: pairs.length, ...fit, note: "Correlation is not causation." };
    this.lastResult = result;
    this.render();
    return result;
  }

  topRows(args) {
    const found = this.resolve(args.dataset);
    if (!found.ok) {
      return found;
    }
    const d = found.dataset;
    const check = this.columnOf(d, args.column, true, "column");
    if (!check.ok) {
      return check;
    }
    const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 20);
    const sign = args.order === "lowest" ? 1 : -1;
    const rows = d.rows.filter((r) => typeof r[args.column] === "number").sort((a, b) => sign * (a[args.column] - b[args.column])).slice(0, limit);
    const result = { kind: "top_rows", dataset: d.id, column: args.column, order: args.order === "lowest" ? "lowest" : "highest", rows };
    this.lastResult = result;
    this.render();
    return result;
  }

  // ---------- rendering ----------
  static el(tag, text, attrs = {}) {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    return node;
  }

  static table(rows, columns, numericColumns = []) {
    const table = DataDeskPage.el("table");
    const numeric = new Set(numericColumns);
    const head = DataDeskPage.el("tr");
    columns.forEach((c) => head.append(DataDeskPage.el("th", c, numeric.has(c) ? { class: "num" } : {})));
    table.append(head);
    rows.forEach((row) => {
      const tr = DataDeskPage.el("tr");
      columns.forEach((c) => {
        const isNumber = typeof row[c] === "number" || numeric.has(c);
        tr.append(DataDeskPage.el("td", String(row[c] ?? ""), isNumber ? { class: "num" } : {}));
      });
      table.append(tr);
    });
    return table;
  }

  render() {
    if (typeof document === "undefined" || !document.querySelector("#dataset-select")) {
      return;
    }
    this.renderData();
    this.renderResult();
  }

  renderData() {
    const d = this.active();
    const select = document.querySelector("#dataset-select");
    select.replaceChildren(...[...this.datasets.values()].map((x) => {
      const option = DataDeskPage.el("option", x.title, { value: x.id });
      option.selected = x.id === this.activeId;
      return option;
    }));
    document.querySelector("#dataset-note").textContent = `${d.note} ${d.rows.length} rows, ${d.columns.length} columns.`;
    const chips = document.querySelector("#column-chips");
    if (chips) {
      chips.replaceChildren(...d.columns.map((name) => {
        const numeric = Stats.isNumeric(d.rows, name);
        return DataDeskPage.el("span", `${name} · ${numeric ? "number" : "text"}`, { class: numeric ? "chip num-chip" : "chip" });
      }));
    }
    document.querySelector("#preview").replaceChildren(DataDeskPage.table(d.rows.slice(0, 8), d.columns, d.columns.filter((c) => Stats.isNumeric(d.rows, c))));
    const columnOptions = (list) => list.map((c) => DataDeskPage.el("option", c, { value: c }));
    const numeric = d.columns.filter((c) => Stats.isNumeric(d.rows, c));
    document.querySelector("#group-by").replaceChildren(...columnOptions(d.columns));
    document.querySelector("#metric").replaceChildren(...columnOptions(numeric));
    document.querySelector("#corr-x").replaceChildren(...columnOptions(numeric));
    document.querySelector("#corr-y").replaceChildren(...columnOptions(numeric));
    const text = d.columns.filter((c) => !numeric.includes(c));
    const idLike = (c) => /(^|_)id$/.test(c);
    const useful = numeric.filter((c) => !idLike(c));
    const pick = (id, list, i) => { if (list.length) { document.querySelector(id).value = list[Math.min(i, list.length - 1)]; } };
    pick("#group-by", text.length ? text : d.columns, 0);
    pick("#metric", useful.length ? useful : numeric, 0);
    pick("#corr-x", useful.length ? useful : numeric, 0);
    pick("#corr-y", useful.length ? useful : numeric, 99);
  }

  renderResult() {
    const box = document.querySelector("#result");
    const heading = document.querySelector("#result-heading");
    const meta = document.querySelector("#result-meta");
    const r = this.lastResult;
    if (!box) {
      return;
    }
    const setHead = (title, pill) => {
      if (heading) heading.textContent = title;
      if (meta) meta.textContent = pill;
    };
    if (!r) {
      setHead("Result", "nothing run yet");
      box.replaceChildren(DataDeskPage.el("p", "No result yet. Run an analysis above, or ask the assistant."));
      return;
    }
    const dataset = this.datasets.get(r.dataset);
    const rowCount = dataset ? dataset.rows.length : r.rows;
    const nodes = [];
    if (r.kind === "describe") {
      setHead("Column summary", `${rowCount} rows · ${r.columns.length} columns · ${r.dataset}`);
      const numeric = r.columns.filter((c) => c.type === "number").map((c) => c.column);
      nodes.push(DataDeskPage.table(r.columns.map((c) => ({
        column: c.column, type: c.type, count: c.count, mean: c.mean ?? "", median: c.median ?? "", std: c.std ?? "",
        min: c.min ?? "", max: c.max ?? "", distinct: c.distinct ?? "",
      })), ["column", "type", "count", "mean", "median", "std", "min", "max", "distinct"], ["count", "mean", "median", "std", "min", "max", "distinct"]));
      nodes.push(DataDeskPage.el("p", "Numbers use the rows that have a value in that column. Text columns show how many distinct values they hold.", { class: "caption" }));
    } else if (r.kind === "group_summary") {
      setHead(`${r.aggregate}${r.metric ? " of " + r.metric : ""} by ${r.groupBy}`, `${rowCount} rows · ${r.groups.length} groups · ${r.dataset}`);
      nodes.push(DataDeskPage.table(r.groups, ["group", "rows", "value"], ["rows", "value"]));
      nodes.push(DataDeskPage.bars(r.groups));
    } else if (r.kind === "correlation") {
      setHead(`${r.x} vs ${r.y}`, `${r.rows} rows · ${r.dataset}`);
      nodes.push(DataDeskPage.el("p", `Pearson r = ${r.r}, a ${Stats.strength(r.r)} ${r.r < 0 ? "negative" : "positive"} relationship over ${r.rows} rows. Least-squares fit: ${r.y} = ${r.slope} × ${r.x} + ${r.intercept}.`, { class: "finding" }));
      nodes.push(DataDeskPage.el("p", `${r.note} r runs from -1 to 1; this page does not test whether it differs from zero.`, { class: "caption" }));
    } else if (r.kind === "top_rows") {
      setHead(`${r.order} ${r.column}`, `${r.rows.length} rows · ${r.dataset}`);
      nodes.push(DataDeskPage.table(r.rows, r.rows.length ? Object.keys(r.rows[0]) : [], r.rows.length ? Object.keys(r.rows[0]).filter((k) => typeof r.rows[0][k] === "number") : []));
    }
    box.replaceChildren(...nodes);
  }

  static bars(groups) {
    const shown = groups.slice(0, 12);
    const label = shown.map((g) => `${g.group} ${g.value}`).join(", ");
    const wrap = DataDeskPage.el("div", undefined, { class: "bars", role: "img", "aria-label": `Bar chart of the table above: ${label}` });
    const max = Math.max(...groups.map((g) => Math.abs(g.value ?? 0)), 1e-9);
    shown.forEach((g) => {
      const row = DataDeskPage.el("div", undefined, { class: "bar-row" });
      const bar = DataDeskPage.el("span", undefined, { class: "bar" });
      bar.style.width = `${Math.max(2, (Math.abs(g.value ?? 0) / max) * 100)}%`;
      row.append(DataDeskPage.el("b", g.group), bar, DataDeskPage.el("i", String(g.value)));
      wrap.append(row);
    });
    wrap.append(DataDeskPage.el("p", `Bar length is relative to the largest value, ${max === 1e-9 ? 0 : max}.`, { class: "caption" }));
    return wrap;
  }

  bind() {
    const $ = (s) => document.querySelector(s);
    const status = (message) => { $("#tool-status").textContent = message; };
    // Example questions put their words in the assistant's own input, so the visitor still
    // sends it themselves. Without a key, they land on the settings panel instead.
    const samples = $("#assistant-samples");
    if (samples) {
      samples.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-question]");
        if (!button) return;
        const input = $("#ns-input");
        if (input) {
          input.value = button.dataset.question;
          input.focus();
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
    }
    const report = (result) => status(result && result.ok === false ? result.reason : "");
    $("#dataset-select").addEventListener("change", (e) => report(this.selectDataset(e.target.value)));
    $("#btn-describe").addEventListener("click", () => report(this.describe()));
    $("#btn-group").addEventListener("click", () => report(this.groupSummary({
      groupBy: $("#group-by").value, metric: $("#metric").value, aggregate: $("#aggregate").value,
    })));
    $("#btn-corr").addEventListener("click", () => report(this.correlate({ x: $("#corr-x").value, y: $("#corr-y").value })));
    $("#btn-top").addEventListener("click", () => report(this.topRows({ column: $("#metric").value, order: "highest", limit: 5 })));
    $("#csv-form").addEventListener("submit", (e) => {
      e.preventDefault();
      report(this.loadCsv($("#csv-name").value, $("#csv-text").value));
    });
    this.render();
  }
}

/** Entry point and exports for the assistant. */
export class App {
  static page = new DataDeskPage();
}

if (typeof document !== "undefined" && document.querySelector("#dataset-select")) {
  App.page.bind();
}
