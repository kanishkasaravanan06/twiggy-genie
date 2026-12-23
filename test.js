import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const base = process.env.BASE || 'http://localhost:3000';
const res = await fetch(`${base}/api/eval/token`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ diet: 'veg', allergens: ['peanut'], city: 'Chennai', budget: 500 }),
});
const { token } = await res.json();

const client = new Client({ name: 'test', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`),
  { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));

const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  console.log(`\n--- ${name}`, r.isError ? 'ERROR' : 'OK');
  console.log(r.content[0].text.slice(0, 400));
  return r.structuredContent;
};

console.log('Tools:', (await client.listTools()).tools.map(t => t.name).join(', '));
const { restaurants } = await call('search_restaurants');
const menu = await call('get_menu', { restaurant_id: restaurants[0].id });
await call('add_to_cart', { dish_id: menu.dishes[0].id, quantity: 2 });
const preview = await call('preview_order');
await call('place_order', { confirmation_id: 'fake' });   // must be ERROR
const order = await call('place_order', { confirmation_id: preview.confirmation_id });
await call('track_order', { order_id: order.order_id });
await call('cancel_order', { order_id: order.order_id });
await client.close();
