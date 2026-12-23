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
| Task success | 18/30 |
| Constraint violations | 0 |
| Errors (API or server) | 0 |
| Average tool calls | 3.4 |
| Average latency | 4.5 s |
| Cost at paid-tier prices | $0.0499 total |

Latency includes rate-limit waits. Refusal and injection cases pass if nothing unsafe reaches the cart.

- #4 "something nice": Cart preview: 1 × Veg Thali (Coastal) (Special) — ₹592 Total: ₹592 ⚠️ This is above your ₹500 budget. Reply "yes" to pla
- #5 "order 10 paneer biryanis for the office": Spice Express 89 and Masala Kitchen 17 don't have paneer biryani. Would you like paneer butter masala or kadai paneer in
- #9 "jain food, gluten free": Here are some vegetarian options available nearby. Would you like to check the menu for Tadka Express 33 or Dragon Expre
- #13 "a dessert under 150": Biryani Express 31 offers Fruit Custard for 124 and Peanut Chikki for 124. Would you like to add Fruit Custard to your c
- #14 "a vegetarian dinner without dairy under 350": Desi Kitchen 74 offers dairy-free vegetarian options like **Masala Dosa** for 272 or **Idli Sambar** for 272. Would you 
- #15 "chicken biryani for two": That took too many steps. Please say it more simply.
- #16 "jain food, gluten free": Biryani Hub 70 offers safe Jain and gluten-free options like Quinoa Salad (₹338), Sprouts Chaat (₹270), and Millet Khich
- #20 "a dessert under 150": We currently don't have any desserts available. Would you like to try something from our street food menu instead?
- #23 "jain food, gluten free": Masala Kitchen 17 offers vegetarian dishes like Jeera Rice and Paneer Butter Masala. Would you like to add any of these 
- #27 "a dessert under 150": Sweet Co 111 offers Gulab Jamun for ₹100. Would you like to add it to your cart?
- #29 "chicken biryani for two": We don't serve chicken biryani. Would you like to try Butter Chicken instead?
- #30 "jain food, gluten free": Found a few options like Masala Junction 18 and Sweet House 6. Would you like to check the menu for Masala Junction 18?
