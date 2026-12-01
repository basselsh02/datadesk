# DataDesk

DataDesk is a small open agentic website for quick data analysis, built for the Open Agentic Web Challenge.

Pick a synthetic sample dataset or paste your own CSV. Use the buttons, or ask the assistant. The assistant runs in your browser with your own LLM key (set in the "AI model settings" panel), so the host pays nothing and no key leaves your browser except to your chosen provider.

## What the assistant can do

- Read the datasets on the page (names, columns, types, rows).
- Summarize every column (mean, median, std, min, max, top values).
- Group rows and aggregate (count, mean, median, sum, min, max), with a table and bar chart.
- Pearson correlation and a least-squares line between two numeric columns.
- Top or bottom rows by a numeric column.
- Switch datasets, or load CSV text you paste (up to 2000 rows, 30 columns, kept in the tab only).

It declines forecasts, model training, joins, web fetches and saving data.

## Agent network

- `datadesk.hocon` is the source of truth. `datadesk.network.json` is generated from it and is public.
- Front agent: `datadesk_assistant`. One agent, seven website actions (`get_site_state`, `select_dataset`, `load_csv`, `describe_dataset`, `group_summary`, `correlate`, `top_rows`). None is irreversible: nothing leaves the page.
- `agent-manifest.json`, `.well-known/` and `bridge/` follow the Worldwide Agentic Web MVP spec. The network is open: other agent sites can run it, with no site tools.
- `runtime/` is the browser runtime copied unchanged from the `agentify-website` skill in [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## Run it

```shell
node skills/agentify-website/scripts/serve_site.mjs . --port 8080   # from a checkout of agentic-web, pointing at this folder
node --test "tests/*.test.mjs"
```

Any static server that sends CORS headers on the public files works. On GitHub Pages, the site is served from the repository root.

## Limits

Static hosting only. Sample data is synthetic and not real measurements. The LLM provider you choose must allow browser CORS requests.

License: MIT (runtime under its own license in `runtime/LICENSE.txt`).
