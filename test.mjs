import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from './server.mjs';

const server = buildServer();
const client = new Client({ name: 'test', version: '1.0.0' });
const [a, b] = InMemoryTransport.createLinkedPair();
await Promise.all([server.connect(a), client.connect(b)]);

// 1. tools advertise the UI
const { tools } = await client.listTools();
const names = tools.map((t) => t.name).sort();
assert.deepEqual(names, ['show_callout', 'show_cards', 'show_chart', 'show_compare', 'show_explainer', 'show_proscons', 'show_quiz', 'show_stats', 'show_steps', 'show_table', 'show_timeline']);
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

console.log('all checks passed');
await client.close();
