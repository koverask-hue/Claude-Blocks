import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer, createHttpApp, loadConfig } from './server.mjs';
import { resolveImage, allowedImageUrl } from './images.mjs';

const server = buildServer();
const client = new Client({ name: 'test', version: '1.0.0' });
const [a, b] = InMemoryTransport.createLinkedPair();
await Promise.all([server.connect(a), client.connect(b)]);

// 1. tools advertise the UI
const { tools } = await client.listTools();
const names = tools.map((t) => t.name).sort();
assert.deepEqual(names, ['show_callout', 'show_cards', 'show_chart', 'show_compare', 'show_diagram', 'show_explainer', 'show_formula', 'show_images', 'show_proscons', 'show_quiz', 'show_stats', 'show_steps', 'show_table', 'show_timeline']);
assert.match(client.getInstructions() ?? '', /WHEN TO USE A BLOCK/);
for (const t of tools) assert.equal(t._meta?.ui?.resourceUri, 'ui://claude-blocks/view', t.name);

// 2. resource serves the app MIME type
const res = await client.readResource({ uri: 'ui://claude-blocks/view' });
assert.equal(res.contents[0].mimeType, 'text/html;profile=mcp-app');
assert.ok(res.contents[0].text.includes('app.connect') || res.contents[0].text.includes('await app.connect()'));

// 3. every block returns structuredContent + text fallback
const calls = {
  show_cards: { cards: [{ title: 'A', subtitle: '$5', url: 'https://example.com' }] },
  show_table: { columns: ['x', 'y'], rows: [['a', 1], ['b', 2]] },
  show_compare: { options: [
    { name: 'A', attributes: [{ label: 'l', value: true }, { label: 'm', value: 'v' }] },
    { name: 'B', attributes: [{ label: 'l', value: false }, { label: 'm', value: 'w' }] } ] },
  show_steps: { steps: [{ title: 's1' }, { title: 's2', detail: 'd' }] },
  show_callout: { body: 'hello' },
  show_explainer: { tldr: 't', points: [{ icon: '🧠', title: 'a' }, { title: 'b', detail: 'd' }], analogy: 'x' },
  show_proscons: { pros: ['p'], cons: ['c'], verdict: 'v' },
  show_timeline: { events: [{ when: '2020', title: 'a' }, { when: '2021', title: 'b', icon: '🚀' }] },
  show_stats: { stats: [{ label: 'Users', value: 1200, trend: 'up', change: '+5%' }] },
  show_chart: { unit: '%', bars: [{ label: 'a', value: 10 }, { label: 'b', value: 20.5 }] },
  show_quiz: { questions: [{ question: 'q?', choices: ['a', 'b'], answer: 1, explain: 'e' }] },
  show_diagram: { code: 'flowchart LR\n  A["Idea"] --> B["Ship"]' },
  show_formula: { name: 'Newton', formula: 'F = m \\cdot a', variables: [{ symbol: 'F', meaning: 'force', unit: 'N' }] },
  show_images: { images: [{ image: 'https://upload.wikimedia.org/x.jpg', caption: 'c' }] },
};
for (const [name, args] of Object.entries(calls)) {
  const r = await client.callTool({ name, arguments: args });
  assert.ok(!r.isError, `${name}: ${JSON.stringify(r.content)}`);
  assert.equal(r.structuredContent.block, name.replace('show_', ''));
  assert.ok(r.content[0].text.length > 0);
}
const tbl = await client.callTool({ name: 'show_table', arguments: calls.show_table });
assert.deepEqual(tbl.structuredContent.rows, [['a', '1'], ['b', '2']]); // numbers coerced to strings

// 3b. emoji are stripped, unknown icons dropped, real icons kept, icon map injected
const em = await client.callTool({ name: 'show_cards', arguments: { heading: '🚀 Launch © plan', cards: [{ title: '✅ Done ✓', icon: '🔥' }, { title: 'B', icon: 'bolt' }] } });
assert.equal(em.structuredContent.heading, 'Launch © plan');
assert.equal(em.structuredContent.cards[0].title, 'Done ✓');
assert.equal(em.structuredContent.cards[0].icon, undefined);
assert.equal(em.structuredContent.cards[1].icon, 'bolt');
assert.ok(!res.contents[0].text.includes('__ICONS__') && res.contents[0].text.includes('"bolt"'));

// 3c. brand logos resolve from Simple Icons; unknown brands are dropped
const lg = await client.callTool({ name: 'show_compare', arguments: { options: [
  { name: 'Nvidia', logo: 'nvidia', attributes: [{ label: 'a', value: 'x' }, { label: 'b', value: 'y' }] },
  { name: 'Nope', logo: 'not-a-real-brand-xyz', attributes: [{ label: 'a', value: 'x' }, { label: 'b', value: 'y' }] } ] } });
assert.equal(lg.structuredContent.options[0].logo.title, 'NVIDIA');
assert.match(lg.structuredContent.options[0].logo.hex, /^[0-9A-F]{6}$/i);
assert.ok(lg.structuredContent.options[0].logo.path.length > 20);
assert.equal(lg.structuredContent.options[1].logo, undefined);

// 3d. charts, diagrams, formulas, images
const line = await client.callTool({ name: 'show_chart', arguments: { type: 'line', labels: ['2023', 2024], series: [{ name: 'A', values: [1, 2] }, { name: 'B', values: [3, 4] }] } });
assert.ok(!line.isError, JSON.stringify(line.content));
assert.deepEqual(line.structuredContent.labels, ['2023', '2024']);
const mism = await client.callTool({ name: 'show_chart', arguments: { type: 'column', labels: ['a', 'b'], series: [{ name: 'A', values: [1] }] } });
assert.ok(mism.isError && /1 values but there are 2 labels/.test(mism.content[0].text));
assert.ok((await client.callTool({ name: 'show_chart', arguments: { type: 'scatter', points: [{ x: 1, y: 2 }, { x: 2, y: 3 }] } })).structuredContent.points);
assert.ok((await client.callTool({ name: 'show_diagram', arguments: { code: 'flowchart LR\n A-->B\n click A "https://x"' } })).isError);
const dg = await client.callTool({ name: 'show_diagram', arguments: calls.show_diagram });
assert.equal(dg.structuredContent.code, calls.show_diagram.code); // newlines/indent preserved
const fx = await client.callTool({ name: 'show_formula', arguments: calls.show_formula });
assert.equal(fx.structuredContent.formula, 'F = m \\cdot a');
const im = await client.callTool({ name: 'show_images', arguments: { images: [{ image: 'https://upload.wikimedia.org/a.jpg' }, { image: 'https://evil.example.com/b.jpg' }] } });
assert.equal(im.structuredContent.images.length, 1);
assert.equal(im.structuredContent.images[0].image.src, 'https://upload.wikimedia.org/a.jpg');
assert.ok((await client.callTool({ name: 'show_images', arguments: { images: [{ image: 'http://upload.wikimedia.org/a.jpg' }] } })).isError);
assert.ok(allowedImageUrl('https://thumb.wikimedia.org/x.jpg') && !allowedImageUrl('https://wikimedia.org.evil.com/x.jpg'));
// subject lookup via Wikipedia (mocked fetch)
const fakeFetch = async (url) => {
  assert.equal(new URL(url).hostname, 'en.wikipedia.org');
  return { ok: true, json: async () => ({ query: { pages: [{ index: 1, title: 'Saturn', fullurl: 'https://en.wikipedia.org/wiki/Saturn',
    thumbnail: { source: 'https://thumb.wikimedia.org/s.jpg?utm_source=x&w=1' } }] } }) };
};
const sat = await resolveImage('Saturn planet test', { fetchImpl: fakeFetch });
assert.deepEqual(sat, { src: 'https://thumb.wikimedia.org/s.jpg?w=1', alt: 'Saturn', credit: 'Wikipedia', href: 'https://en.wikipedia.org/wiki/Saturn' });
assert.equal(await resolveImage('nothing here test', { fetchImpl: async () => ({ ok: true, json: async () => ({}) }) }), undefined);
assert.equal(await resolveImage('offline test', { fetchImpl: async () => { throw new Error('down'); } }), undefined);

// 4. bad input rejected (non-http url, too few options)
for (const [name, args] of [
  ['show_cards', { cards: [{ title: 'x', url: 'javascript:alert(1)' }] }],
  ['show_compare', { options: [calls.show_compare.options[0]] }],
  ['show_quiz', { questions: [{ question: 'q', choices: ['a', 'b'], answer: 2 }] }],
]) {
  const r = await client.callTool({ name, arguments: args }).catch((e) => ({ isError: true, e }));
  assert.ok(r.isError, `${name} should reject`);
}

// 5. UI script is valid JS
const html = readFileSync('ui.html', 'utf8');
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const f = join(mkdtempSync(join(tmpdir(), 'cb-')), 'ui-check.mjs');
writeFileSync(f, script);
execFileSync(process.execPath, ['--check', f]); // throws on syntax error
for (const k of names.map((n) => n.replace('show_', ''))) assert.ok(new RegExp(`\\n    ${k}\\(d\\)`).test(script), `ui.html missing renderer ${k}`);

// 6. HTTP bearer auth
{
  const TOKEN = 'x'.repeat(40);
  const srv = createHttpApp({ token: TOKEN }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}/mcp`;
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const post = (auth) => fetch(url, { method: 'POST', body, headers: {
    'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(auth ? { authorization: auth } : {}) } });
  const none = await post();
  assert.equal(none.status, 401);
  assert.match(none.headers.get('www-authenticate') ?? '', /^Bearer/);
  assert.equal((await post('Bearer wrong-token')).status, 401);
  assert.equal((await post(`Basic ${TOKEN}`)).status, 401);
  assert.equal((await fetch(url)).status, 401); // GET is guarded too
  const ok = await post(`Bearer ${TOKEN}`);
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /show_cards/);
  srv.close();
}

// 6b. rate limit + health check
{
  const srv = createHttpApp({ rateLimit: 3 }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const codes = [];
  for (let i = 0; i < 4; i++) codes.push((await fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: i, method: 'tools/list' }) })).status);
  assert.deepEqual(codes, [200, 200, 200, 429]);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  srv.close();
}

// 6c. behind a CDN, limits are per real client (CF-Connecting-IP), not per edge server
{
  const srv = createHttpApp({ rateLimit: 2, trustProxy: true }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const hit = (ip) => fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'cf-connecting-ip': ip },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }).then((r) => r.status);
  assert.deepEqual([await hit('1.1.1.1'), await hit('1.1.1.1'), await hit('1.1.1.1'), await hit('2.2.2.2')], [200, 200, 429, 200]);
  assert.equal((await (await fetch(`${base}/healthz`, { headers: { 'cf-connecting-ip': '1.1.1.1' } })).json()).ipSource, 'cf-connecting-ip');
  srv.close();
}

// 7. config fails closed when exposed without a token
assert.ok(loadConfig({}).config, 'local without token is allowed');
assert.match(loadConfig({ ALLOWED_HOSTS: 'x.example.com' }).error, /Refusing/);
assert.match(loadConfig({ HOST: '0.0.0.0' }).error, /Refusing/);
assert.ok(loadConfig({ HOST: '0.0.0.0', ALLOW_NO_AUTH: '1' }).config);
assert.match(loadConfig({ MCP_AUTH_TOKEN: 'short' }).error, /32 characters/);
assert.equal(loadConfig({ HOST: '0.0.0.0', MCP_AUTH_TOKEN: 'y'.repeat(32) }).config.token, 'y'.repeat(32));

console.log('all checks passed');
await client.close();
