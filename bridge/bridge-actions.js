// The actions DataDesk shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this one, the bridge loads this module in a hidden frame on DataDesk's origin,
// which has no page: no visitor's pasted CSV and no visitor's clicks exist here.
//
// Every shared action is a read over the two built-in synthetic sample datasets, which
// the public page already shows, so every site may call them.
import { App } from "../script.js";

class BridgeActions {
  /** Every site on the web, used only because these reads return the public sample data. */
  static EVERY_SITE = ["*"];

  /** The actions a caller may use, each wrapped from the page's own method. */
  static registerActions(actions) {
    for (const definition of BridgeActions.definitions()) {
      actions.register(definition);
    }
  }

  static sharing() {
    return { effect: "read", availability: "bridge", callerOrigins: BridgeActions.EVERY_SITE };
  }

  static datasetProp() {
    return { type: "string", description: "Dataset id from get_site_state. Omit for coffee_orders." };
  }

  /** The sample data only: a visitor's pasted CSV never leaves the page's own tab. */
  static sampleState() {
    const state = App.page.getState();
    return {
      ...state,
      datasets: state.datasets.filter((dataset) => !dataset.id.startsWith("upload_")),
    };
  }

  static definitions() {
    return [
      {
        ...BridgeActions.sharing(),
        name: "get_site_state",
        description:
          "Read the two synthetic sample datasets on this site (ids, titles, row counts, column names and types), a few example rows, the limits, and the site's links, including Endpoint Primer. Only the built-in sample data is readable from here: a visitor's pasted CSV stays in their own tab. Call it before answering about the data.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        execute: () => BridgeActions.sampleState(),
      },
      {
        ...BridgeActions.sharing(),
        name: "describe_dataset",
        description:
          "Summarize every column of one sample dataset: count, mean, median, standard deviation, min and max for numbers; distinct counts and top values for text. Reads only; changes nothing.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          properties: { dataset: BridgeActions.datasetProp() },
        },
        execute: (args) => App.page.describe(args?.dataset),
      },
      {
        ...BridgeActions.sharing(),
        name: "group_summary",
        description:
          "Group the rows of one sample dataset by a column and aggregate a numeric column (mean, median, sum, min, max) or count rows. Returns up to 50 groups, highest first. Reads only; changes nothing.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["groupBy"],
          properties: {
            dataset: BridgeActions.datasetProp(),
            groupBy: { type: "string", description: "Column to group by." },
            metric: { type: "string", description: "Numeric column to aggregate. Not needed for count." },
            aggregate: { type: "string", enum: ["count", "mean", "median", "sum", "min", "max"], description: "Default mean." },
          },
        },
        execute: (args) => App.page.groupSummary(args || {}),
      },
      {
        ...BridgeActions.sharing(),
        name: "correlate",
        description:
          "Pearson correlation and a least-squares line between two numeric columns of one sample dataset. Correlation is not causation. Reads only; changes nothing.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["x", "y"],
          properties: {
            dataset: BridgeActions.datasetProp(),
            x: { type: "string", description: "Numeric column for x." },
            y: { type: "string", description: "Numeric column for y." },
          },
        },
        execute: (args) => App.page.correlate(args || {}),
      },
      {
        ...BridgeActions.sharing(),
        name: "top_rows",
        description: "The rows of one sample dataset with the highest or lowest value of a numeric column, up to 20. Reads only; changes nothing.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
          required: ["column"],
          properties: {
            dataset: BridgeActions.datasetProp(),
            column: { type: "string", description: "Numeric column to rank by." },
            order: { type: "string", enum: ["highest", "lowest"], description: "Default highest." },
            limit: { type: "integer", minimum: 1, maximum: 20, description: "How many rows. Default 5." },
          },
        },
        execute: (args) => App.page.topRows(args || {}),
      },
    ];
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
export { BridgeActions };
