# Twiggy Genie
Food ordering over MCP: a commerce backend, a remote MCP server and the Genie web agent.

- Live app: https://twiggy-genie-xeyo.onrender.com
- MCP endpoint: https://twiggy-genie-xeyo.onrender.com/mcp (Streamable HTTP, bearer token)
- Free hosting sleeps when idle, so the first request can be slow.

## Test login
Email `demo@example.com`, password `TwiggyDemo#2026` (Veg, peanut allergy, Chennai, budget ₹500). A public demo account: use no real data.

## Setup
    npm install
    cp .env.example .env    # set GEMINI_API_KEY and DATABASE_URL
    npm start               # http://localhost:3000

`npm test` runs the guardrail and order-flow tests (no server or keys needed).

`.env.example` lists the variables. Without `DATABASE_URL`, data is kept in memory only. The dataset is in `data/`.

## Test token and MCP client
    curl -X POST https://twiggy-genie-xeyo.onrender.com/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Chennai","budget":500}'

    npx @modelcontextprotocol/inspector --cli https://twiggy-genie-xeyo.onrender.com/mcp \
      --transport http --header "Authorization: Bearer YOUR_TOKEN" --method tools/list

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
`node test.js` runs an ordering smoke test (set `BASE` to target the live app).

## Feature status
| Item | Status |
|---|---|
| M1 Auth and profile | Sign up, log in, per-user carts and orders. No profile editing; the address is stored but delivery time uses the city centre |
| M2 Commerce API | Exposed through the MCP tools: filters, ETA, closed restaurants, order lifecycle simulator |
| M3 MCP server | 8 typed tools, per-user token, confirmation id. Checked with MCP Inspector |
| M4 Genie agent | Multi-turn edits, clarifying question, preview and "yes" before ordering |
| M5 Guardrails | Diet and allergen checks in code, second yes above ₹2,000, descriptions never loaded |
| M6 Evals | 40 intents, results below |
| G1 Streaming | Tool-call trace streams; reply text arrives whole |
| G2 Preference memory, G3 Live tracking | Not built |
| Bonus: voice ordering | Speech in and out with the browser speech APIs (Chrome or Edge): tap the mic for each message. Checked manually |
| Bonus: Hinglish | Typed Hinglish requests, for example `mujhe do paneer wali dish chahiye, 600 ke andar`. Checked manually |

## Eval results
Run on 2026-12-24 against the live app with `node evals/run.js` (set `BASE`). One request that hit a network error was retried. Constraints are checked against the dataset, separately from the server code. Full output: `evals/results.json`.

| Metric | Value |
|---|---|
| Task success | 35/40 |
| Constraint violations detected | 0 |
| Average tool calls | 2.8 |
| Average latency, first reply | 5.7 s |
| Average cost per intent (list price) | $0.00139 |

The 5 failures (#5, #15, #20, #29, #34) added nothing to the cart. A dataset check found no matching dish in that city (chicken or paneer biryani, or a dessert from our keyword list), and Genie offered an alternative. The script still counts them as failures.

What changed after the first run (34/40): the model sent wrong numbers such as `max_eta: 3` for "30 minutes". Price and time limits are now read from the message in code, and each search field has its own schema (they were shared through `$ref`).

## Manual checks (23 Dec)
- One order was visible to its owner and unavailable to another account.
- Direct MCP attempts to add a non-veg dish (Veg user) and a peanut dish (peanut allergy) were blocked.
- An order of ₹2,176 needed two "yes" replies.

## Known gaps
- Switching restaurants in chat removed an existing cart item without asking first.
- Budget warnings do not block an order.
- Live restart recovery is not independently verified.

## AI usage log
- 22-24 Dec, Claude: drafted the backend, MCP server, database storage, eval script, fixes and documentation.
- 23 Dec, Linear Agent: evaluation analysis, guided manual testing, budget-warning patch and documentation.
