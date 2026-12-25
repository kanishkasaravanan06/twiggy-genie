# Architecture

## Components

```mermaid
flowchart TD
  Web[Genie web chat] --> Agent[Genie agent and Gemini]
  Agent --> Local[In-memory MCP client]
  Local --> Tools[MCP tools]
  External[MCP Inspector or external client] --> HTTP[Authenticated /mcp endpoint]
  HTTP --> Tools
  Tools --> Core[Commerce rules in core.js]
  Core --> Memory[In-memory state]
  Core --> Queue[Queued database writes]
  Queue --> PG[(Postgres)]
  Data[Dataset JSON via data.js] --> Core
```

## Responsibilities

- `server.js` defines Express routes, authentication, and eight typed MCP tools.
- `genie.js` handles conversation history, Gemini tool calls, cart previews, and explicit order confirmation.
- `core.js` implements search, menus, carts, confirmations, orders, and safety checks.
- `data.js` maps dataset fields. Restaurant descriptions are not loaded, reducing exposure to injected instructions.
- `db.js` creates tables and queues parameterized writes. Reads use in-memory state; `core.load()` restores persisted state.

## Data model

Users store diet, allergens, city, budget, address, and optional coordinates.
Accounts reference users and store salted password hashes.
Tokens reference users and store token hashes.
Carts store per-user item quantities.
Confirmations store a user, cart snapshot, and expiry.
Orders store a user, item snapshot, total, placement time, and cancellation flag.

## Order controls

Cart additions and checkout validate diet, allergens, and restaurant opening status.
Preview creates a five-minute confirmation bound to the user and cart snapshot.
Placement rejects invalid, expired, reused, or changed-cart confirmations.
Orders above INR 2,000 require an additional confirmation flag.
The Genie chat asks for explicit confirmation before placement and asks again above INR 2,000.

## Simulation

Status is calculated from elapsed time, with 30 seconds per stage:
PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED.
Cancellation is allowed only during PLACED or ACCEPTED.

## Trade-offs and limitations

- The storage design assumes one server instance.
- Queued writes are not a multi-statement database transaction.
- Conversation history is process-local.
- Search uses strict dish-name word matching and a small dessert keyword list.
- A price limit stated in chat is kept in process memory for preview warnings.
- A previously suspected web cart synchronization issue did not reproduce in fresh quantity-change and removal tests.
- Free hosting may introduce cold-start delays.

## Why the confirmation id lives in code
A prompt can be ignored or injected; a server check cannot be talked around. `place_order` needs an id issued by `preview_order`, and the Genie model is not given that tool.

## Ask versus act
The system prompt tells Genie to ask one question only when a request names no food, diet, meal or price. Price and delivery-time limits are parsed from the message in code.

## Verification
See the eval results and manual checks in README.md. They do not prove complete safety.
