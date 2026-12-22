import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as c from './core.js';

const s = z.string(), n = z.number(), b = z.boolean();
const item = z.object({ dish_id: s, name: s, quantity: n, price: n });
const cart = { items: z.array(item), total: n };
const order = { order_id: s, status: s, total: n };

const TOOLS = [
  ['search_restaurants', 'Search open restaurants in the user city, filtered by their diet and allergens', c.searchRestaurants,
    { cuisine: s.optional(), veg_only: b.optional(), max_price: n.optional(), min_rating: n.optional(), max_eta: n.optional() },
    { restaurants: z.array(z.object({ id: s, name: s, cuisine: s, rating: n, eta_minutes: n, matching_dishes: n })) }],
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

const profile = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']), allergens: z.array(s).default([]),
  city: s.min(1), budget: n.positive(), address: s.optional(), lat: n.optional(), lng: n.optional(),
});
const creds = z.object({ email: z.string().email(), password: s.min(8) });
const accounts = new Map();
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32);

app.post('/api/eval/token', (req, res) => {
  const p = profile.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues });
  res.json({ token: c.issueToken(c.createUser(p.data)) });
});
app.post('/api/signup', (req, res) => {
  const a = creds.safeParse(req.body), p = profile.safeParse(req.body.profile);
  if (!a.success || !p.success || accounts.has(a.data.email)) return res.status(400).json({ error: 'Invalid or taken' });
  const salt = crypto.randomBytes(16), userId = c.createUser(p.data);
  accounts.set(a.data.email, { salt, hash: hash(a.data.password, salt), userId });
  res.json({ token: c.issueToken(userId) });
});
app.post('/api/login', (req, res) => {
  const a = creds.safeParse(req.body), acc = a.success && accounts.get(a.data.email);
  if (!acc || !crypto.timingSafeEqual(acc.hash, hash(a.data.password, acc.salt)))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: c.issueToken(acc.userId) });
});

app.all('/mcp', async (req, res) => {
  const user = c.users.get(c.tokens.get(req.headers.authorization?.replace(/^Bearer /i, '')));
  if (!user) return res.status(401).json({ error: 'Bearer token required' });
  if (req.method !== 'POST') return res.status(405).end();
  const server = new McpServer({ name: 'twiggy', version: '0.1.0' });
  for (const [name, description, fn, inputSchema, outputSchema] of TOOLS)
    server.registerTool(name, { description, inputSchema, outputSchema }, async args => {
      try {
        const out = fn(user, args);
        return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
      } catch (e) {
        return { content: [{ type: 'text', text: e.message }], isError: true };
      }
    });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

app.listen(process.env.PORT || 3000, () => console.log('Twiggy up'));
