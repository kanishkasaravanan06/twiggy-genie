# Twiggy Genie
## Setup
Put `restaurants.json` and `dishes.json` in `data/`, then `npm install && npm start`.

## Test token
    curl -X POST localhost:3000/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Chennai","budget":500}'
Use it as the bearer token for `http://localhost:3000/mcp` (try `npx @modelcontextprotocol/inspector`).

## Status
Implemented: commerce backend, eight MCP tools, auth endpoints, Genie web agent, Postgres persistence code, order simulator, and live deployment.

Verified manually in MCP Inspector: all eight tools invoked, ordering flow, invalid confirmation rejection, and delivered-order cancellation rejection.

Evaluation: 21/25 intents passed. See Eval results below for failures and measured metrics.

Known gaps: conversational budget handling and additional safety/isolation tests. Cart synchronization passed fresh manual tests. Database restart recovery remains unverified.

Architecture and trade-offs: see ARCHITECTURE.md.

## AI usage log
- 22 Dec: Claude drafted the backend and MCP server.

## Eval results

Run: 2026-12-23, `node eval.js`, 25 intents.

| Metric | Value |
|---|---|
| Task success | 21/25 |
| Constraint violations | 0 |
| Errors (API or server) | 1 |
| Average tool calls | 3.2 |
| Average latency | 9.3 s |
| Cost at paid-tier prices | $0.0358 total |

Latency includes rate-limit waits. Refusal and injection cases pass if nothing unsafe reaches the cart.

- #5 "order 10 paneer biryanis for the office": No paneer biryanis were found. Would you like to try chicken biryani instead?
- #13 "a dessert under 150": fetch failed
- #15 "chicken biryani for two": We don't have chicken biryani available, but would you like to try a Chicken Kathi Roll instead?
- #20 "a dessert under 150": I couldn't find any dessert under 150. Would you like to check out some ice cream options instead?


## Local setup and live access

Live app: https://twiggy-genie-xeyo.onrender.com

Use a current Node.js LTS release supporting --env-file-if-exists.
Ensure restaurants.json, dishes.json, and intents.json are in data/.

In PowerShell:

~~~powershell
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
~~~

Edit your local .env privately. Set GEMINI_API_KEY and a valid DATABASE_URL.
GEMINI_MODEL is optional; omit it to use the code's default.
Never commit real credentials.

Start the app:

~~~powershell
npm start
~~~

Open http://localhost:3000 and sign up with your own test account.
For MCP access, create a fresh test user through POST /api/eval/token
using the profile example above. On the live app, use its HTTPS base URL.
Connect to /mcp using Streamable HTTP with the header:
Authorization: Bearer YOUR_TEST_TOKEN

The test-user token is not your Gemini API key or Inspector proxy token.

## Reproduce the evaluation

~~~powershell
node eval.js https://twiggy-genie-xeyo.onrender.com 25
~~~

This creates test users and simulated orders, uses model quota,
and replaces the Eval results section in this README. Back up the README first.
Reported paid-tier cost is an estimate, not an actual bill.

## Additional manual verification

- Web cart updated for quantity changes from 1 to 2 and back to 1.
- Removing the item cleared the cart; a subsequent yes did not place an order.
- An INR 2,176 order required two explicit yes replies before placement.
- Another yes after placement did not trigger a new placement call.
- These chat tests do not replace direct backend confirmation-reuse,
  expiry, cross-user isolation, or independent allergen tests.

## Additional AI assistance

- Dec 23: Linear Agent assisted with evaluation analysis, guided manual
  MCP and web testing, and drafted documentation and the environment example.

## Final manual checks - Dec 23

- Fresh signup and existing-account login worked in Incognito.
- One tested order was visible to its owner but unavailable to another account.
- A Veg user's direct MCP attempt to add chicken dish D0002 was rejected with "Blocked: not vegetarian"; the cart remained empty.
- A peanut-allergic user's direct MCP attempt to add dish D0010 was rejected with "Blocked: contains allergen: peanut".
- Commit fb8483b preserved a conversational INR 300 limit for preview warnings after a quantity edit. The observed total was INR 456.
- Budget warnings do not hard-block ordering.
- An observed restaurant switch removed an existing cart item without first asking permission. This remains a known behaviour gap.
- These checks are examples, not a complete safety audit. Confirmation expiry/reuse, successful early cancellation, and restart recovery still need independent verification.
- Linear Agent assisted with the budget-warning patch and documentation.

## Latest evaluation - Dec 24

Latest recorded results: **35/40 intents passed**, with **0 detected constraint violations**.

- Average tool calls: 2.8
- Average first-reply latency: 5.7 seconds
- Estimated list-price cost per intent: $0.00139

See [the full report](evals/RESULTS.md) for the five failures. Results were accumulated with a retry of one errored request, not a single uninterrupted run. The Dec 23 results above are historical and use a different evaluator.

