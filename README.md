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
- Ask [Endpoint Primer](https://endpoint-primer.pages.dev/), another agentic site, what a statistics word in the question means (p-value, confidence interval, statistical significance), after the visitor agrees on a consent card.

It declines forecasts, model training, significance tests, joins, web fetches and saving data.

## Agent network

- `datadesk.hocon` is the source of truth. `datadesk.network.json` is generated from it and is public.
- Front agent: `datadesk_assistant`. It calls seven website actions (`get_site_state`, `select_dataset`, `load_csv`, `describe_dataset`, `group_summary`, `correlate`, `top_rows`) and one partner network. No action is irreversible: nothing leaves the page except the request the visitor sends.
- `agent-manifest.json`, `.well-known/` and `bridge/` follow the Worldwide Agentic Web MVP spec (profile 0.3).
- `runtime/` is the browser runtime copied unchanged from the `agentify-website` skill in [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

## Callable by other agent sites

Other agentic websites can run this network in their own visitor's browser:

```
https://basselsh02.github.io/datadesk/datadesk
```

They add that URL to the calling agent's `tools`, `https://basselsh02.github.io` to `allowed_peers`, and a `link_labels` entry for the consent card.

`bridge/bridge-actions.js` shares five read-only actions with every site (`callerOrigins: ["*"]`): `get_site_state`, `describe_dataset`, `group_summary`, `correlate`, `top_rows`. They answer from the two built-in synthetic sample datasets only. A visitor's pasted CSV is never reachable from the bridge, and `load_csv` and `select_dataset` are not shared.

## Linked site

- Partner: **Endpoint Primer**, `https://endpoint-primer.pages.dev/endpoint_primer`. DataDesk's assistant asks it what a statistics word means, and gives its link from `website_get_site_state`.
- The visitor sees a consent card with the partner's name, its origin and the first 140 characters of the request before anything is sent. **Always allow** skips the card for that host until the page is reloaded.
- A request carries one or two sentences with the term to explain. The assistant is told never to put names, emails, phone numbers or codes in it; the runtime does not filter it, so the visitor checks it on the card.
- The partner's network runs in this browser on the visitor's key, with only the actions its bridge shares with this site (its glossary reads). A call costs more than the card's token estimate.
- `allowed_peers` in `agent-manifest.json` names the partner origin, and `peer_policy.mode` stays `closed`.

## Run it

```shell
node skills/agentify-website/scripts/serve_site.mjs . --port 8080   # from a checkout of agentic-web, pointing at this folder
node --test "tests/*.test.mjs"
```

Any static server that sends CORS headers on the public files works. On GitHub Pages, the site is served from the repository root.

Rebuild the network after changing the `.hocon`:

```shell
node skills/agentify-website/scripts/build_network.mjs datadesk.hocon --manifest agent-manifest.json
```

## Limits

Static hosting only. Sample data is synthetic and not real measurements. The LLM provider you choose must allow browser CORS requests. The network file, including its instructions, is public.

License: MIT (runtime under its own license in `runtime/LICENSE.txt`).
