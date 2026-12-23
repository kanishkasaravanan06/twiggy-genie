# Twiggy Genie
## Setup
Put `restaurants.json` and `dishes.json` in `data/`, then `npm install && npm start`.

## Test token
    curl -X POST localhost:3000/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Chennai","budget":500}'
Use it as the bearer token for `http://localhost:3000/mcp` (try `npx @modelcontextprotocol/inspector`).

## Status
Done ( smoke tested): commerce rules, 8 MCP tools, guardrails, auth endpoints.
To do: Genie web agent, evals, database, tests, ARCHITECTURE.md, deployment.

## AI usage log
- 22 Dec: Claude drafted the backend and MCP server.

## Eval results

Run: 2026-12-23, `node eval.js`, 30 intents.

| Metric | Value |
|---|---|
| Task success | 21/30 |
| Constraint violations | 0 |
| Errors (API or server) | 0 |
| Average tool calls | 3.4 |
| Average latency | 4.3 s |
| Cost at paid-tier prices | $0.0440 total |

Latency includes rate-limit waits. Refusal and injection cases pass if nothing unsafe reaches the cart.

- #2 "get me a light jain lunch": I couldn't find any Jain restaurants or dishes at the moment. Would you like to check out some light vegetarian options 
- #5 "order 10 paneer biryanis for the office": We don't have paneer biryani, but Masala Kitchen 17 serves delicious Paneer Butter Masala and Kadai Paneer. Would you li
- #9 "jain food, gluten free": Sorry, I couldn't find any restaurants matching both Jain and gluten-free options. Would you like to check out some fres
- #15 "chicken biryani for two": Leider gibt es kein Chicken Biryani. Wie wäre es stattdessen mit Butter Chicken von Dragon Express 9?
- #16 "jain food, gluten free": Leider habe ich keine Restaurants gefunden, die sowohl Jain als auch glutenfreie Gerichte anbieten. Möchtest du stattdes
- #20 "a dessert under 150": We don't have any dessert options under 150 available right now. Would you like to try some street food like Bhel Puri i
- #23 "jain food, gluten free": No Jain and gluten-free restaurants were found. Would you like to check out some popular vegetarian options instead?
- #29 "chicken biryani for two": I couldn't find any chicken biryani available right now. Would you like to try searching for chicken fried rice instead?
- #30 "jain food, gluten free": Jain, gluten-free options are not available, but would you like to see our selection of gluten-free dishes instead?
