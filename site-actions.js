// Registers DataDesk's operations with the agent runtime. Each action wraps a method the
// page's own buttons also call, so the assistant and the page share one set of rules.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readState());
    actions.register(SiteActions.selectDataset());
    actions.register(SiteActions.loadCsv());
    actions.register(SiteActions.describe());
    actions.register(SiteActions.groupSummary());
    actions.register(SiteActions.correlate());
    actions.register(SiteActions.topRows());
  }

  static datasetProp() {
    return { type: "string", description: "Dataset id from website_get_site_state. Omit for the active dataset." };
  }

  static readState() {
    return {
      name: "get_site_state",
      description: "Read the datasets on this page (ids, titles, row counts, column names and types), the active dataset with its first rows, the limits and the latest result. Call it before answering about the data, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static selectDataset() {
    return {
      name: "select_dataset",
      description: "Call only when the visitor asks to switch data. Makes a dataset the active one on the page. Use an id from website_get_site_state. Returns the new state.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", enum: App.page.datasetIds(), description: "Dataset id." } },
      },
      execute: (args) => App.page.selectDataset(args.id),
    };
  }

  static loadCsv() {
    return {
      name: "load_csv",
      description: "Call only when the visitor gives CSV text to analyze. Parses it, adds it as a dataset and makes it active. The first line is the header. Up to 2000 rows and 30 columns. Stays in this browser tab. Returns the new state, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "csv"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 60, description: "A short name for the data." },
          csv: { type: "string", minLength: 3, maxLength: 200000, description: "The CSV text, exactly as the visitor gave it." },
        },
      },
      execute: (args) => App.page.loadCsv(args.name, args.csv),
    };
  }

  static describe() {
    return {
      name: "describe_dataset",
      description: "Summarize every column of a dataset: count, mean, median, standard deviation, min and max for numbers; distinct counts and top values for text. Shows the result on the page. Changes no data.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, properties: { dataset: SiteActions.datasetProp() } },
      execute: (args) => App.page.describe(args.dataset),
    };
  }

  static groupSummary() {
    return {
      name: "group_summary",
      description: "Group rows by a column and aggregate a numeric column (mean, median, sum, min, max) or count rows. Returns up to 50 groups, highest first, and shows a table and chart on the page. Use column names from website_get_site_state. Changes no data.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["groupBy"],
        properties: {
          dataset: SiteActions.datasetProp(),
          groupBy: { type: "string", description: "Column to group by." },
          metric: { type: "string", description: "Numeric column to aggregate. Not needed for count." },
          aggregate: { type: "string", enum: ["count", "mean", "median", "sum", "min", "max"], description: "Default mean." },
        },
      },
      execute: (args) => App.page.groupSummary(args),
    };
  }

  static correlate() {
    return {
      name: "correlate",
      description: "Pearson correlation and a least-squares line between two numeric columns. Shows the result on the page. Correlation is not causation: say so when you explain it. Changes no data.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["x", "y"],
        properties: {
          dataset: SiteActions.datasetProp(),
          x: { type: "string", description: "Numeric column for x." },
          y: { type: "string", description: "Numeric column for y." },
        },
      },
      execute: (args) => App.page.correlate(args),
    };
  }

  static topRows() {
    return {
      name: "top_rows",
      description: "The rows with the highest or lowest value of a numeric column, up to 20. Shows them on the page. Changes no data.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["column"],
        properties: {
          dataset: SiteActions.datasetProp(),
          column: { type: "string", description: "Numeric column to rank by." },
          order: { type: "string", enum: ["highest", "lowest"], description: "Default highest." },
          limit: { type: "integer", minimum: 1, maximum: 20, description: "How many rows. Default 5." },
        },
      },
      execute: (args) => App.page.topRows(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
