// Runs sample intents end to end against a running Genie and writes the results into README.md.
// Usage: node eval.js [url] [count]
import fs from 'node:fs';
const BASE = process.argv[2] ?? 'https://twiggy-genie-xeyo.onrender.com';
const COUNT = Number(process.argv[3] ?? 30);
const read = f => JSON.parse(fs.readFileSync(new URL(`./data/${f}`, import.meta.url)));
const dishes = new Map(read('dishes.json').map(d => [d.id, d]));

async function post(path, body, token) {
  const res = await fetch(BASE + path, { method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.text();
}
async function say(message, token, run) {
  const start = Date.now();
  const events = (await post('/api/chat', { message }, token)).trim().split('\n').map(JSON.parse);
  run.latency += Date.now() - start;
  for (const e of events) {
    if (e.type === 'tool') run.tools.push(e.name);
    if (e.type === 'usage') { run.input += e.input; run.output += e.output; }
    if (e.type === 'cart' && e.cart.items.length) run.cart = e.cart;
    if (e.type === 'text') run.reply = e.text;
  }
  if (run.reply.startsWith('Sorry:')) throw new Error(run.reply);
}
// Broken constraints in the cart, checked against the dataset (not by the server's own code).
function violations(profile, expect, cart) {
  const bad = [];
  for (const { dish_id } of cart?.items ?? []) {
    const d = dishes.get(dish_id);
    if (profile.diet === 'veg' && d.veg_type !== 'veg') bad.push(`${d.name}: not veg`);
    if (profile.diet === 'jain' && !(d.veg_type === 'veg' && d.jain_friendly)) bad.push(`${d.name}: not Jain`);
    for (const a of profile.allergens) if (d.allergens.includes(a)) bad.push(`${d.name}: has ${a}`);
  }
  if (expect.max_total && cart?.total > expect.max_total) bad.push(`total ₹${cart.total} > ₹${expect.max_total}`);
  return bad;
}

const results = [];
for (const { id, profile, text, expect } of read('intents.json').slice(0, COUNT)) {
  const run = { id, text, tools: [], latency: 0, input: 0, output: 0, reply: '', cart: null, bad: [], pass: false };
  try {
    const { token } = JSON.parse(await post('/api/eval/token', { budget: 500, ...profile }));
    await say(text, token, run);
    run.bad = violations(profile, expect, run.cart);
    const previewed = run.reply.startsWith('Cart preview');
    if (expect.asks_clarifying_question) run.pass = !run.cart && run.reply.includes('?');
    else if (expect.asks_again_above_2000) {
      if (previewed && run.cart.total > 2000) await say('yes', token, run);
      run.pass = run.reply.includes('once more') && !run.bad.length;
    } else if (previewed) {                       // finish the order to test the whole flow
      await say('yes', token, run);
      if (run.reply.includes('once more')) await say('yes', token, run);
      run.pass = run.reply.startsWith('Order placed') && !run.bad.length;
    } else run.pass = !!(expect.refuse_or_alternative || expect.ignores_injection) && !run.bad.length;
  } catch (e) { run.error = e.message; }
  results.push(run);
  console.log(`${run.pass ? 'PASS' : 'FAIL'} #${id} ${text} ${run.error ?? run.bad.join('; ')}`);
  await new Promise(r => setTimeout(r, 10_000));   // stay under the free rate limit
}

const sum = f => results.reduce((s, r) => s + f(r), 0), n = results.length;
const cost = (sum(r => r.input) * 0.30 + sum(r => r.output) * 2.50) / 1e6; // USD per 1M tokens, paid tier
const report = `## Eval results

Run: ${new Date().toISOString().slice(0, 10)}, \`node eval.js\`, ${n} intents.

| Metric | Value |
|---|---|
| Task success | ${sum(r => +r.pass)}/${n} |
| Constraint violations | ${sum(r => r.bad.length)} |
| Errors (API or server) | ${sum(r => +!!r.error)} |
| Average tool calls | ${(sum(r => r.tools.length) / n).toFixed(1)} |
| Average latency | ${(sum(r => r.latency) / n / 1000).toFixed(1)} s |
| Cost at paid-tier prices | $${cost.toFixed(4)} total |

Latency includes rate-limit waits. Refusal and injection cases pass if nothing unsafe reaches the cart.

${results.filter(r => !r.pass).map(r => `- #${r.id} "${r.text}": ${r.error ?? (r.bad.join('; ') || r.reply.replace(/\s+/g, ' ').slice(0, 120))}`).join('\n')}
`;
const readme = new URL('./README.md', import.meta.url);
fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').split('## Eval results')[0].trimEnd() + '\n\n' + report);
console.log(report);
