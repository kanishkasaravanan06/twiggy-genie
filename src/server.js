import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as c from './core.js';
import { connect, flush } from './db.js';
import pg from 'pg';
import { chat } from './genie.js';

const s = z.string(), n = z.number(), b = z.boolean();
const item = z.object({ dish_id: s, name: s, quantity: n, price: n });
const cart = { items: z.array(item), total: n };
const order = { order_id: s, status: s, total: n };

const TOOLS = [
  ['search_restaurants', 'Search open restaurants in the user city, filtered by their diet and allergens', c.searchRestaurants,
    { query: z.string().optional().describe('dish name such as "chicken biryani", or "dessert"'), cuisine: z.string().optional(), veg_only: b.optional(), min_spice: z.number().optional().describe("1 to 5, use 4 for spicy"), max_price: z.number().optional().describe("price in rupees, pass the full amount such as 300"), min_rating: z.number().optional(), max_eta: z.number().optional() },
    { restaurants: z.array(z.object({ id: s, name: s, cuisine: s, rating: n, eta_minutes: n, matching_dishes: n,
      sample_dishes: z.array(z.object({ id: s, name: s, price: n })) })) }],
  ['get_menu', 'Dishes this user can safely eat', c.getMenu, { restaurant_id: s },
    { open: b, dishes: z.array(z.object({ id: s, name: s, price: n, spice: s, eta_minutes: n })) }],
  ['add_to_cart', 'Set a dish quantity (0 removes it)', c.addToCart, { dish_id: s, quantity: n.int().min(0).max(50) }, cart],
  ['view_cart', 'Show the cart', c.viewCart, {}, cart],
  ['preview_order', 'Preview the cart and get a confirmation id. Show it and wait for the user to say yes.', c.previewOrder, {},
    { ...cart, confirmation_id: s, over_budget: b, requires_extra_confirmation: b }],
  ['place_order', 'Place the previewed order after the user says yes', c.placeOrder,
    { confirmation_id: s, confirm_high_value: b.optional() }, order],
  ['track_order', 'Order status', c.trackOrder, { order_id: s }, order],
  ['cancel_order', 'Cancel before preparation starts', c.cancelOrder, { order_id: s }, order],
];

const app = express();
app.use(express.json());
app.use(express.static('public'));
const safe = handler => (req, res) => handler(req, res).catch(e => {   // a DB error must not crash the server
  console.error(e.message);
  if (!res.headersSent) res.status(500).json({ error: 'Server error' });
});

const profile = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']), allergens: z.array(s).default([]),
  city: s.min(1), budget: n.positive(), address: z.string().optional(), lat: z.number().optional(), lng: z.number().optional(),
});
const creds = z.object({ email: z.string().email(), password: s.min(8) });
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');

app.post('/api/eval/token', safe(async (req, res) => {
  const p = profile.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues });
  const token = c.issueToken(c.createUser(p.data));
  await flush();
  res.json({ token });
}));
app.post('/api/signup', safe(async (req, res) => {
  const a = creds.safeParse(req.body), p = profile.safeParse(req.body.profile);
  if (!a.success || !p.success || c.accounts.has(a.data.email)) return res.status(400).json({ error: 'Invalid or taken' });
  const salt = crypto.randomBytes(16).toString('hex'), userId = c.createUser(p.data);
  c.createAccount(a.data.email, { salt, hash: hash(a.data.password, salt), userId });
  const token = c.issueToken(userId);
  await flush();
  res.json({ token });
}));
app.post('/api/login', safe(async (req, res) => {
  const a = creds.safeParse(req.body), acc = a.success && c.accounts.get(a.data.email);
  if (!acc || !crypto.timingSafeEqual(Buffer.from(acc.hash), Buffer.from(hash(a.data.password, acc.salt))))
    return res.status(401).json({ error: 'Wrong email or password' });
  const token = c.issueToken(acc.userId);
  await flush();
  res.json({ token });
}));

function buildServer(user) {
  const server = new McpServer({ name: 'twiggy', version: '0.1.0' });
  for (const [name, description, fn, inputSchema, outputSchema] of TOOLS)
    server.registerTool(name, { description, inputSchema, outputSchema }, async args => {
      try {
        const out = fn(user, args);
        await flush();
        return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
      } catch (e) {
        return { content: [{ type: 'text', text: e.message }], isError: true };
      }
    });
  return server;
}

app.post('/api/chat', safe(async (req, res) => {
  const user = c.userFor(req.headers.authorization?.replace(/^Bearer /i, ''));
  if (!user) return res.status(401).json({ error: 'Please log in' });
  const message = String(req.body.message ?? '').slice(0, 500);
  res.setHeader('Content-Type', 'application/x-ndjson');
  const send = event => res.write(JSON.stringify(event) + '\n');
  try { await chat(user, buildServer(user), message, send); }
  catch (e) { console.error(e.message); send({ type: 'text', text: 'Sorry: ' + e.message }); }
  res.end();
}));

app.all('/mcp', async (req, res) => {
  const user = c.userFor(req.headers.authorization?.replace(/^Bearer /i, ''));
  if (!user) return res.status(401).json({ error: 'Bearer token required' });
  if (req.method !== 'POST') return res.status(405).end();
  const server = buildServer(user);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

if (process.env.DATABASE_URL) {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  pool.on('error', e => console.error('Database error:', e.message));
  await connect(pool);
  await c.load();
  console.log('Database connected');
} else console.log('No DATABASE_URL: data is kept in memory only');

app.listen(process.env.PORT || 3000, () => console.log('Twiggy up'));
