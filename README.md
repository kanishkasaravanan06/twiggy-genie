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
