// Guardrail and order-flow tests against the real dataset. No server, database or API key needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/core.js';
import { restaurants, dishes } from '../src/data.js';

const make = (p = {}) => c.userFor(c.issueToken(c.createUser(
  { diet: 'nonveg', allergens: [], city: 'Chennai', budget: 500, ...p })));
const all = [...dishes.values()];
const openDish = (ok = () => true) => all.find(d => {
  const r = restaurants.get(d.restaurantId);
  return r.open && r.city === 'chennai' && ok(d);
});
const add = (user, d, quantity = 1) => c.addToCart(user, { dish_id: d.id, quantity });

test('blocks a dish with the user allergen', () => {
  const d = openDish(x => x.allergens.includes('peanut'));
  assert.throws(() => add(make({ allergens: ['peanut'] }), d), /allergen/);
});

test('blocks dishes that break the diet', () => {
  assert.throws(() => add(make({ diet: 'veg' }), openDish(x => !x.veg)), /vegetarian/);
  assert.throws(() => add(make({ diet: 'jain' }), openDish(x => x.veg && !x.jain)), /Jain/);
});

test('closed restaurants cannot take orders', () => {
  const d = all.find(x => !restaurants.get(x.restaurantId).open);
  assert.throws(() => add(make(), d), /closed/);
});

test('place_order needs a confirmation id that is valid, own and unused', () => {
  const a = make(), b = make(), d = openDish();
  add(a, d); add(b, d);
  const { confirmation_id } = c.previewOrder(a);
  assert.throws(() => c.placeOrder(a, { confirmation_id: 'fake' }), /Invalid/);
  assert.throws(() => c.placeOrder(b, { confirmation_id }), /Invalid/);
  assert.equal(c.placeOrder(a, { confirmation_id }).status, 'PLACED');
  assert.throws(() => c.placeOrder(a, { confirmation_id }), /Invalid/);
});

test('rejects an expired confirmation and a changed cart', t => {
  const user = make(), d = openDish();
  add(user, d);
  const first = c.previewOrder(user);
  add(user, d, 5);
  assert.throws(() => c.placeOrder(user, first), /Cart changed/);
  const second = c.previewOrder(user), later = Date.now() + 6 * 60_000;
  t.mock.method(Date, 'now', () => later);
  assert.throws(() => c.placeOrder(user, second), /expired/);
});

test('orders above 2000 need a second confirmation', () => {
  const user = make(), d = openDish();
  add(user, d, Math.ceil(2001 / d.price));
  const preview = c.previewOrder(user);
  assert.equal(preview.requires_extra_confirmation, true);
  assert.throws(() => c.placeOrder(user, preview), /2,000/);
  assert.equal(c.placeOrder(user, { ...preview, confirm_high_value: true }).status, 'PLACED');
});

test('users cannot see or cancel each other\'s orders', () => {
  const a = make(), b = make();
  add(a, openDish());
  const { order_id } = c.placeOrder(a, c.previewOrder(a));
  assert.throws(() => c.trackOrder(b, { order_id }), /not found/);
  assert.throws(() => c.cancelOrder(b, { order_id }), /not found/);
  assert.equal(c.cancelOrder(a, { order_id }).status, 'CANCELLED');
});

test('restaurant descriptions never reach tool output', () => {
  assert.ok([...restaurants.values()].every(r => !('description' in r)));
});
