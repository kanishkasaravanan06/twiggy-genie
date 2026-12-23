import crypto from 'node:crypto';
import { restaurants, dishes } from './data.js';
import { save, query } from './db.js';

const users = new Map(), tokens = new Map();
export const accounts = new Map();
const carts = new Map(), confirmations = new Map(), orders = new Map();
const fail = m => { throw new Error(m); };
const sha = t => crypto.createHash('sha256').update(t).digest('hex'); // raw tokens are never stored
export const userFor = token => users.get(tokens.get(sha(token ?? '')));
export function issueToken(userId) {
  const t = crypto.randomBytes(32).toString('hex');
  tokens.set(sha(t), userId);
  save('insert into tokens values ($1,$2)', [sha(t), userId]);
  return t;
}
export function createUser(p) {
  const id = crypto.randomUUID(); users.set(id, { id, ...p });
  save('insert into users values ($1,$2,$3,$4,$5,$6,$7,$8)',
    [id, p.diet, p.allergens, p.city, p.budget, p.address ?? null, p.lat ?? null, p.lng ?? null]);
  return id;
}
export function createAccount(email, a) {
  accounts.set(email, a);
  save('insert into accounts values ($1,$2,$3,$4)', [email, a.salt, a.hash, a.userId]);
}
const saveCart = (userId, cart) => save(
  'insert into carts values ($1,$2) on conflict (user_id) do update set items = $2',
  [userId, JSON.stringify([...cart])]);

export async function load() {            // restore everything after a restart
  for (const u of await query('select * from users'))
    users.set(u.id, { ...u, budget: Number(u.budget) });
  for (const t of await query('select * from tokens')) tokens.set(t.hash, t.user_id);
  for (const a of await query('select * from accounts'))
    accounts.set(a.email, { salt: a.salt, hash: a.hash, userId: a.user_id });
  for (const c of await query('select * from carts')) carts.set(c.user_id, new Map(c.items));
  for (const c of await query('select * from confirmations'))
    confirmations.set(c.id, { userId: c.user_id, snapshot: c.snapshot, expires: Number(c.expires) });
  for (const o of await query('select * from orders'))
    orders.set(o.id, { userId: o.user_id, items: o.items, total: Number(o.total),
      placedAt: Number(o.placed_at), cancelled: o.cancelled });
}
// Guardrails: fail closed when data is missing.
const ALIAS = { milk: 'dairy', lactose: 'dairy', wheat: 'gluten', prawn: 'shellfish',
  shrimp: 'shellfish', groundnut: 'peanut', soya: 'soy' };
const norm = a => {
  const k = a.trim().toLowerCase().replace(/[\s-]+/g, '_').replace(/s$/, '');
  return ALIAS[k] ?? k;
};
function violation(user, d) {
  if (user.diet === 'veg' && !d.veg) return 'not vegetarian';
  if (user.diet === 'jain' && !(d.veg && d.jain)) return 'not Jain-friendly';
  if (user.diet === 'eggetarian' && !(d.veg || d.egg)) return 'not eggetarian';
  if (user.allergens.length) {
    if (!d.allergens) return 'allergen information missing';
    const hit = user.allergens.map(norm).filter(Boolean).find(a =>
      (a === 'egg' && d.egg) || d.allergens.map(norm).some(x => x.includes(a) || a.includes(x)));
    if (hit) return `contains allergen: ${hit}`;
  }
  return null;
}

const km = (a, b) => {
  const r = x => x * Math.PI / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
function location(user) {           // saved coordinates, else the city's centre
  if (user.lat != null && user.lng != null) return user;
  const c = [...restaurants.values()].filter(r => r.city === user.city.toLowerCase());
  return { lat: c.reduce((s, r) => s + r.lat, 0) / c.length, lng: c.reduce((s, r) => s + r.lng, 0) / c.length };
}
const eta = (user, r, prep) => Math.round(prep + km(location(user), r) * 3); // 3 min per km
const menuOf = id => [...dishes.values()].filter(d => d.restaurantId === id);

const DESSERTS = ['brownie', 'custard', 'gulab jamun', 'rasmalai', 'chikki']; // the data has no category field
// Words about diet or mealtime are not dish names; the profile already filters by diet.
const FILLER = /\b(jain|veg|vegetarian|food|meal|dish|dishes|lunch|dinner|breakfast|light|free|gluten)\b|-/g;
function matches(d, query) {
  const name = d.name.toLowerCase(), text = (query ?? '').toLowerCase().replace(FILLER, ' ').trim();
  if (/^(desserts?|sweets?)$/.test(text)) return DESSERTS.some(w => name.includes(w));
  return text.split(/\s+/).every(word => name.includes(word));
}
export function searchRestaurants(user, q) {
  const out = [];
  for (const r of restaurants.values()) {
    if (r.city !== user.city.toLowerCase() || !r.open) continue;
    if (q.cuisine && !r.cuisine.toLowerCase().includes(q.cuisine.toLowerCase())) continue;
    if (q.min_rating && r.rating < q.min_rating) continue;
    const ok = menuOf(r.id).filter(d => !violation(user, d) && matches(d, q.query) && (!q.veg_only || d.veg) &&
      (!q.max_price || d.price <= q.max_price) && (!q.min_spice || Number(d.spice) >= q.min_spice) && (!q.max_eta || eta(user, r, d.prep) <= q.max_eta));
    if (ok.length) out.push({ id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating,
      eta_minutes: Math.min(...ok.map(d => eta(user, r, d.prep))), matching_dishes: ok.length,
      sample_dishes: ok.sort((a, b) => a.price - b.price).slice(0, 3).map(d => ({ id: d.id, name: d.name, price: d.price })) });
  }
  return { restaurants: out.sort((a, b) => b.rating - a.rating).slice(0, 10) };
}

export function getMenu(user, { restaurant_id }) {
  const r = restaurants.get(restaurant_id) ?? fail('Unknown restaurant');
  return { open: r.open, dishes: menuOf(r.id).filter(d => !violation(user, d))
    .map(d => ({ id: d.id, name: d.name, price: d.price, spice: String(d.spice), eta_minutes: eta(user, r, d.prep) })) };
}

export function viewCart(user) {
  const items = [...(carts.get(user.id) ?? [])].map(([id, qty]) => {
    const d = dishes.get(id);
    return { dish_id: id, name: d.name, quantity: qty, price: d.price };
  });
  return { items, total: items.reduce((s, i) => s + i.price * i.quantity, 0) };
}

// quantity replaces the current value; 0 removes the dish.
export function addToCart(user, { dish_id, quantity }) {
  const d = dishes.get(dish_id) ?? fail('Unknown dish');
  const cart = new Map(carts.get(user.id));
  if (quantity === 0) cart.delete(dish_id);
  else {
    const bad = violation(user, d); if (bad) fail(`Blocked: ${bad}`);
    if (!restaurants.get(d.restaurantId)?.open) fail('Restaurant is closed');
    const first = cart.keys().next().value;
    if (first && dishes.get(first).restaurantId !== d.restaurantId)
      fail('Cart has another restaurant. Ask the user, then remove those items first.');
    cart.set(dish_id, quantity);
  }
  carts.set(user.id, cart);
  saveCart(user.id, cart);
  return viewCart(user);
}

function check(user) {
  const cart = carts.get(user.id);
  if (!cart?.size) fail('Cart is empty');
  for (const id of cart.keys()) {
    const d = dishes.get(id), bad = violation(user, d);
    if (bad) fail(`Blocked: ${d.name} ${bad}`);
    if (!restaurants.get(d.restaurantId)?.open) fail('Restaurant is closed');
  }
  return viewCart(user);
}

export function previewOrder(user) {
  const cart = check(user), id = crypto.randomUUID();
  confirmations.set(id, { userId: user.id, snapshot: JSON.stringify(cart), expires: Date.now() + 5 * 60_000 });
  save('insert into confirmations values ($1,$2,$3,$4)', [id, user.id, ...[confirmations.get(id).snapshot, confirmations.get(id).expires]]);
  return { ...cart, confirmation_id: id, over_budget: cart.total > user.budget,
    requires_extra_confirmation: cart.total > 2000 };
}

export function placeOrder(user, { confirmation_id, confirm_high_value }) {
  const c = confirmations.get(confirmation_id);
  if (!c || c.userId !== user.id || c.expires < Date.now()) fail('Invalid or expired confirmation id');
  const cart = check(user);
  if (JSON.stringify(cart) !== c.snapshot) fail('Cart changed. Preview again.');
  if (cart.total > 2000 && !confirm_high_value) fail('Over ₹2,000: ask the user again, then set confirm_high_value');
  confirmations.delete(confirmation_id);
  carts.delete(user.id);
  save('delete from confirmations where id = $1', [confirmation_id]);
  save('delete from carts where user_id = $1', [user.id]);
  const id = crypto.randomUUID();
  orders.set(id, { userId: user.id, ...cart, placedAt: Date.now(), cancelled: false });
  const o = orders.get(id);
  save('insert into orders values ($1,$2,$3,$4,$5,false)', [id, user.id, JSON.stringify(o.items), o.total, o.placedAt]);
  return { order_id: id, status: 'PLACED', total: cart.total };
}

// Simulator: status follows elapsed time (30 s per step), so no timers are needed.
const STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
function own(user, id) {
  const o = orders.get(id);
  return o?.userId === user.id ? o : fail('Order not found');
}
export function trackOrder(user, { order_id }) {
  const o = own(user, order_id);
  return { order_id, total: o.total, status: o.cancelled ? 'CANCELLED'
    : STEPS[Math.min(4, Math.floor((Date.now() - o.placedAt) / 30_000))] };
}
export function cancelOrder(user, { order_id }) {
  const t = trackOrder(user, { order_id });
  if (!['PLACED', 'ACCEPTED'].includes(t.status)) fail(`Cannot cancel: ${t.status}`);
  own(user, order_id).cancelled = true;
  save('update orders set cancelled = true where id = $1', [order_id]);
  return { ...t, status: 'CANCELLED' };
}
