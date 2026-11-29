import { readFileSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { ICONS, ICON_NAMES } from './icons.mjs';
import { resolveLogo } from './brands.mjs';
import { resolveImagesDeep, IMAGE_DOMAINS } from './images.mjs';

const UI_URI = 'ui://claude-blocks/view';
const UI_HTML = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'ui.html'), 'utf8').replace('__ICONS__', JSON.stringify(ICONS));

const cell = z.union([z.string(), z.number()]).transform(String);
const link = z.string().url().refine((u) => /^https?:\/\//i.test(u), 'http(s) only').optional();
// Unknown icon names are dropped instead of failing the call.
const icon = z.string().optional().transform((v) => (v && ICONS[v] ? v : undefined))
  .describe('Line-icon name from the server instructions list, e.g. "bolt", "shield", "clock". Not an emoji.');
// Real brand logo (Simple Icons). Unknown brands are dropped; the block falls back to `icon`.
const logo = z.string().optional().transform(resolveLogo)
  .describe('Brand name for a real company, product or app, e.g. "nvidia", "amd", "spotify". Shows its official logo.');
const heading = z.string().optional().describe('Short plain title shown above the block. No emoji.');

// Blocks never show emoji: strip pictographs from every string the model sends.
// Keeps typographic symbols (© ® ™ ↔ ★) that Unicode also tags as pictographic.
const EMOJI = /(?![\u00A9\u00AE\u2122\u2194\u2605])\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F\u20E3]/gu;
const VERBATIM = new Set(['code', 'formula', 'symbol', 'path']); // whitespace matters here
const clean = (v, key) => typeof v === 'string'
  ? (VERBATIM.has(key) ? v.replace(EMOJI, '') : v.replace(EMOJI, '').replace(/\s{2,}/g, ' ').trim())
  : Array.isArray(v) ? v.map((x) => clean(x, key))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x, k)])) : v;

const IMAGE_DESC = 'Real picture: a subject to illustrate, e.g. "Eiffel Tower", "Human heart", "Saturn", "Golden retriever" (the server finds a real photo or diagram on Wikipedia), or a direct https image URL from Wikimedia, Unsplash, Imgur, Pexels or GitHub. Never invent URLs.';
const image = z.string().optional().describe(IMAGE_DESC);

// Sent to the model when it connects: the "how to use this server" guide.
export const INSTRUCTIONS = `claude-blocks renders rich visual blocks in the chat. Use them to make answers easier to scan and understand, the way a great teacher uses a whiteboard.

WHEN TO USE A BLOCK (pick the best fit, not every block):
- Explaining a concept, "what is X", "how does X work", ELI5 -> show_explainer (TL;DR + key points + analogy).
- Several things to browse (places, products, tools, ideas) -> show_cards.
- X vs Y / which should I pick -> show_compare (2-4 options, SAME attributes in SAME order).
- Should I do X / evaluating one thing -> show_proscons.
- How-to, setup, recipe, plan -> show_steps.
- History, roadmap, schedule, process over time -> show_timeline.
- Key numbers, results, stats, summary metrics -> show_stats (2-6 tiles, use trend up/down).
- Numbers -> show_chart. Pick the type: column/bar to compare categories, line/area for change over time (several series allowed), pie/donut for parts of a whole (max ~6 slices), scatter for relationships.
- Processes, flows, decisions, architectures, relationships, plans over time -> show_diagram (Mermaid: flowchart, sequence, mindmap, timeline, gantt, state, ER, class, quadrant).
- Formulas and equations (physics, maths, finance, chemistry) -> show_formula with a legend of every symbol.
- Things people should SEE (animals, places, landmarks, artworks, anatomy, planets, objects, famous people) -> show_images, or add "image" to cards / explainer / timeline items.
- Raw structured data with 3+ rows -> show_table.
- One crucial warning, tip or takeaway -> show_callout.
- After teaching something, to check understanding or when asked to quiz -> show_quiz.

STYLE:
- No emoji anywhere in blocks (they are stripped). Use the "icon" field with a line-icon name instead, where it helps scanning. Pick the most literal match; skip the icon if nothing fits. Available icons: ${ICON_NAMES.join(', ')}.
- When an item IS a real company, product, app or service (NVIDIA, AMD, Spotify, Tesla, Python...), set "logo" to its name so its official logo shows. Use logo instead of icon for those; never use colored dots or icons to stand in for a brand.
- Headings are short and plain, sentence case (e.g. "How batteries work", "Pro vs Max").
- Keep text in blocks short: titles 1-5 words, details 1-2 sentences. Plain words, no jargon unless explained.
- Write 1-2 sentences of normal prose before the block to frame it, and optionally a one-line takeaway after. Never repeat the block's content in prose.
- A long answer may combine 2-3 different blocks (e.g. explainer -> steps -> callout) with a sentence between them. Do not stack the same block type twice.
- Never invent numbers or facts to fill a block. Fewer real items beats padding.

VISUALS:
- Prefer showing over telling: a chart beats a list of numbers, a diagram beats a paragraph describing steps or relationships, a real image beats a description of how something looks.
- For "image", pass a short subject name, not a URL, unless you have a real URL from search results. If no good image exists, the block still works without it.
- Keep Mermaid simple and valid: short node labels in quotes, no styling or click directives.

SKIP BLOCKS for: casual chat, one-line answers, code (use code fences), emotional or sensitive conversations, and when the user asks for plain text.`;

const blocks = {
  show_explainer: {
    title: 'Explainer',
    description:
      'Teach a concept simply: a one-sentence TL;DR, 2-6 key points each with a line icon, an optional everyday analogy, and an optional "example". Best block for "what is", "how does it work", "explain like I\'m 5".',
    inputSchema: {
      heading,
      tldr: z.string().describe('The whole idea in one plain sentence'),
      image,
      points: z.array(z.object({ icon, logo, title: z.string(), detail: z.string().optional() })).min(2).max(6),
      analogy: z.string().optional().describe('"It\'s like..." comparison to everyday life'),
      example: z.string().optional().describe('Short concrete example'),
    },
    text: (a) => `TL;DR: ${a.tldr}\n` + a.points.map((p) => `- ${p.title}${p.detail ? `: ${p.detail}` : ''}`).join('\n') + (a.analogy ? `\nAnalogy: ${a.analogy}` : '') + (a.example ? `\nExample: ${a.example}` : ''),
  },
  show_cards: {
    title: 'Cards',
    description:
      'Render 1-12 items as a visual card grid (places, products, options, articles, people, ideas). Each card: icon, title, subtitle, short blurb, optional badge, tags and link.',
    inputSchema: {
      heading,
      cards: z
        .array(
          z.object({
            icon,
            logo,
            title: z.string(),
            subtitle: z.string().optional().describe('e.g. price, location, author'),
            body: z.string().optional().describe('1-2 sentences'),
            badge: z.string().optional().describe('short label, e.g. "Best pick"'),
            tags: z.array(z.string()).max(5).optional(),
            url: link,
            image,
          }),
        )
        .min(1)
        .max(12),
    },
    text: (a) => `${a.heading ?? 'Cards'}:\n` + a.cards.map((c) => `- ${c.title}${c.subtitle ? ` (${c.subtitle})` : ''}${c.body ? `: ${c.body}` : ''}`).join('\n'),
  },
  show_compare: {
    title: 'Comparison',
    description:
      'Side-by-side comparison of 2-4 options on the SAME attributes (same labels, same order). Use for "X vs Y" decisions. Values: text, true (✓), false (✗) or "partial" (◐). Mark the recommended option with highlight=true.',
    inputSchema: {
      heading,
      options: z
        .array(
          z.object({
            icon,
            logo,
            name: z.string(),
            price: z.string().optional(),
            highlight: z.boolean().optional().describe('true for the recommended option'),
            verdict: z.string().optional().describe('one-line takeaway'),
            attributes: z.array(z.object({ label: z.string(), value: z.union([z.string(), z.boolean()]).transform(String) })).min(2).max(10),
          }),
        )
        .min(2)
        .max(4),
    },
    text: (a) => a.options.map((o) => `${o.name}${o.price ? ` (${o.price})` : ''}: ` + o.attributes.map((x) => `${x.label}=${x.value}`).join('; ')).join('\n'),
  },
  show_proscons: {
    title: 'Pros & cons',
    description: 'Two-column pros vs cons for ONE decision or thing, with an optional bottom-line verdict. 2-6 items per side.',
    inputSchema: {
      heading,
      pros: z.array(z.string()).min(1).max(6),
      cons: z.array(z.string()).min(1).max(6),
      verdict: z.string().optional().describe('one-sentence bottom line'),
    },
    text: (a) => `Pros:\n${a.pros.map((p) => `+ ${p}`).join('\n')}\nCons:\n${a.cons.map((c) => `- ${c}`).join('\n')}${a.verdict ? `\nVerdict: ${a.verdict}` : ''}`,
  },
  show_steps: {
    title: 'Steps',
    description:
      'Numbered, tickable step-by-step walkthrough (2-10 steps) for how-tos, setups, recipes, plans. Each step: short imperative title, optional icon, optional detail and time estimate.',
    inputSchema: {
      heading,
      steps: z.array(z.object({ icon, title: z.string(), detail: z.string().optional(), time: z.string().optional().describe('e.g. "5 min"') })).min(2).max(10),
    },
    text: (a) => a.steps.map((s, i) => `${i + 1}. ${s.title}${s.detail ? ` - ${s.detail}` : ''}`).join('\n'),
  },
  show_timeline: {
    title: 'Timeline',
    description: 'Vertical timeline of 2-12 dated events or phases (history, roadmap, schedule, life of a process). Each: when, title, optional detail and icon.',
    inputSchema: {
      heading,
      events: z.array(z.object({ when: z.string(), icon, logo, image, title: z.string(), detail: z.string().optional() })).min(2).max(12),
    },
    text: (a) => a.events.map((e) => `${e.when}: ${e.title}${e.detail ? ` - ${e.detail}` : ''}`).join('\n'),
  },
  show_stats: {
    title: 'Stats',
    description: '2-6 big-number tiles for key metrics or facts. Each: label, value, optional icon, optional change text and trend (up/down/flat) shown as a colored arrow.',
    inputSchema: {
      heading,
      stats: z.array(z.object({
        icon,
        logo,
        label: z.string(),
        value: cell,
        change: z.string().optional().describe('e.g. "+12% vs 2024"'),
        trend: z.enum(['up', 'down', 'flat']).optional(),
        good: z.enum(['up', 'down']).optional().describe('which direction is good; default up'),
      })).min(1).max(6),
    },
    text: (a) => a.stats.map((s) => `${s.label}: ${s.value}${s.change ? ` (${s.change})` : ''}`).join('\n'),
  },
  show_chart: {
    title: 'Chart',
    description:
      'Charts from real numbers. type: "bar" (horizontal, ranked, supports logos), "column", "line", "area", "pie", "donut", "scatter". ' +
      'Simple: give `bars` [{label, value}]. Multi-series / time: give `labels` (x categories) + `series` [{name, values}] with one value per label. ' +
      'Scatter: give `points` [{x, y, label}]. Pie/donut use the first series (or bars).',
    inputSchema: {
      heading,
      type: z.enum(['bar', 'column', 'line', 'area', 'pie', 'donut', 'scatter']).default('bar'),
      unit: z.string().optional().describe('e.g. "%", "km", "$"'),
      bars: z.array(z.object({ label: z.string(), value: z.number(), icon, logo })).min(1).max(20).optional(),
      labels: z.array(cell).max(40).optional().describe('x-axis categories, e.g. years or months'),
      series: z.array(z.object({ name: z.string(), values: z.array(z.number()).max(40) })).min(1).max(6).optional(),
      points: z.array(z.object({ x: z.number(), y: z.number(), label: z.string().optional() })).max(200).optional(),
      xLabel: z.string().optional(),
      yLabel: z.string().optional(),
      caption: z.string().optional().describe('source or note'),
    },
    check: (a) => {
      if (a.type === 'scatter') return a.points?.length >= 2 ? null : 'scatter needs at least 2 points';
      if (a.series) {
        if (!a.labels) return 'series needs labels';
        const bad = a.series.find((x) => x.values.length !== a.labels.length);
        return bad ? `series "${bad.name}" has ${bad.values.length} values but there are ${a.labels.length} labels` : null;
      }
      return a.bars?.length >= 1 ? null : 'give bars, or labels + series, or points';
    },
    text: (a) => a.type === 'scatter' ? a.points.map((p) => `${p.label ?? ''} (${p.x}, ${p.y})`).join('\n')
      : a.series ? [['', ...a.labels].join(' | '), ...a.series.map((x) => [x.name, ...x.values].join(' | '))].join('\n')
      : a.bars.map((b) => `${b.label}: ${b.value}${a.unit ?? ''}`).join('\n'),
  },
  show_diagram: {
    title: 'Diagram',
    description:
      'Draw a diagram from Mermaid code: flowchart (processes, decisions), sequenceDiagram (who talks to whom), mindmap (topic overview), timeline, gantt (project plan), stateDiagram-v2, erDiagram, classDiagram, quadrantChart. ' +
      'Keep it small (<= ~15 nodes), labels short and quoted. No style/classDef/click lines.',
    inputSchema: {
      heading,
      code: z.string().min(5).max(5000).describe('Mermaid source, e.g. "flowchart LR\n  A[\"Idea\"] --> B[\"Build\"] --> C[\"Ship\"]"'),
      caption: z.string().optional(),
    },
    check: (a) => (/\b(click|javascript:|href)\b/i.test(a.code) ? 'click/links are not allowed in diagrams' : null),
    text: (a) => '```mermaid\n' + a.code + '\n```',
  },
  show_formula: {
    title: 'Formula',
    description: 'Typeset a formula or equation (LaTeX) with a legend explaining every symbol, plus an optional worked example. Great for physics, maths, chemistry, finance.',
    inputSchema: {
      heading,
      name: z.string().optional().describe('e.g. "Newton\'s second law"'),
      formula: z.string().min(1).max(500).describe('LaTeX without $ delimiters, e.g. "F = m \\cdot a"'),
      variables: z.array(z.object({ symbol: z.string().describe('LaTeX, e.g. "m"'), meaning: z.string(), unit: z.string().optional() })).max(10).optional(),
      example: z.string().optional().describe('short worked example in words, e.g. "A 2 kg ball accelerating at 3 m/s² needs 6 N."'),
    },
    text: (a) => `${a.name ? a.name + ': ' : ''}${a.formula}` + (a.variables?.length ? '\n' + a.variables.map((v) => `${v.symbol} = ${v.meaning}${v.unit ? ` (${v.unit})` : ''}`).join('\n') : '') + (a.example ? `\nExample: ${a.example}` : ''),
  },
  show_images: {
    title: 'Images',
    description: 'Show 1-6 real pictures with captions so the user can SEE what you are describing (animals, places, objects, anatomy, art, planets). layout "hero" makes the first image large.',
    inputSchema: {
      heading,
      layout: z.enum(['grid', 'hero']).default('grid'),
      images: z.array(z.object({ image: z.string().describe(IMAGE_DESC), caption: z.string().optional() })).min(1).max(6),
    },
    check: (a) => (a.images.some((x) => x.image && typeof x.image === 'object') ? null : 'no matching images found; describe it in text instead'),
    text: (a) => a.images.map((x) => `[image: ${x.caption ?? x.image?.alt ?? ''}]`).join('\n'),
  },
  show_table: {
    title: 'Table',
    description: 'Sortable table for 3+ rows with 2+ columns of comparable data. Each row is an array of cell values in column order. Use plain text in cells (✓ and ✗ are fine).',
    inputSchema: {
      heading,
      columns: z.array(z.string()).min(2).max(8),
      rows: z.array(z.array(cell)).min(1).max(50),
      caption: z.string().optional(),
    },
    text: (a) => [a.columns.join(' | '), ...a.rows.map((r) => r.join(' | '))].join('\n'),
  },
  show_callout: {
    title: 'Callout',
    description: 'Highlighted box for ONE key takeaway, warning, tip, success note or notable fact. Do not use for ordinary prose.',
    inputSchema: {
      kind: z.enum(['info', 'warning', 'tip', 'success', 'fact']).default('info'),
      icon,
      heading: z.string().optional(),
      body: z.string(),
    },
    text: (a) => `${a.kind.toUpperCase()}${a.heading ? ` - ${a.heading}` : ''}: ${a.body}`,
  },
  show_quiz: {
    title: 'Quiz',
    description: 'Interactive 1-5 question multiple-choice quiz to check understanding. The user clicks an answer and sees right/wrong plus the explanation. `answer` is the 0-based index of the correct choice.',
    inputSchema: {
      heading,
      questions: z.array(z.object({
        question: z.string(),
        choices: z.array(z.string()).min(2).max(5),
        answer: z.number().int().min(0),
        explain: z.string().optional().describe('why the answer is right'),
      }).refine((q) => q.answer < q.choices.length, 'answer index out of range')).min(1).max(5),
    },
    text: (a) => a.questions.map((q, i) => `${i + 1}. ${q.question}\n` + q.choices.map((c, j) => `   ${String.fromCharCode(65 + j)}) ${c}`).join('\n')).join('\n'),
  },
};

export function buildServer() {
  const server = new McpServer({ name: 'claude-blocks', version: '0.6.1' }, { instructions: INSTRUCTIONS });

  for (const [name, def] of Object.entries(blocks)) {
    registerAppTool(
      server,
      name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.inputSchema,
        annotations: { readOnlyHint: true, openWorldHint: false },
        _meta: { ui: { resourceUri: UI_URI } },
      },
      async (raw) => {
        const args = await resolveImagesDeep(clean(raw));
        if (args.images) args.images = args.images.filter((x) => x.image && typeof x.image === 'object');
        const problem = def.check?.(args);
        if (problem) return { isError: true, content: [{ type: 'text', text: `${name}: ${problem}` }] };
        return {
          content: [{ type: 'text', text: def.text(args) }],
          structuredContent: { block: name.replace('show_', ''), ...args },
        };
      },
    );
  }

  registerAppResource(server, 'Claude Blocks view', UI_URI, { description: 'Renderer for claude-blocks tools' }, async () => ({
    contents: [
      {
        uri: UI_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: UI_HTML,
        _meta: { ui: { csp: { resourceDomains: ['https://unpkg.com', ...IMAGE_DOMAINS] } } },
      },
    ],
  }));
  return server;
}

// ---------- HTTP (stateless Streamable HTTP) ----------

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1'];
const digest = (s) => createHash('sha256').update(s).digest();

/** Express middleware: require `Authorization: Bearer <token>`. Constant-time compare. */
export function bearerAuth(token) {
  const want = digest(token);
  return (req, res, next) => {
    const m = /^Bearer\s+(\S+)\s*$/i.exec(req.get('authorization') ?? '');
    if (m && timingSafeEqual(digest(m[1]), want)) return next();
    res.set('WWW-Authenticate', 'Bearer realm="claude-blocks"');
    res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Unauthorized' }, id: null });
  };
}

/** Express middleware: fixed-window per-IP limit (requests per minute). In-memory, per instance. */
export function rateLimit(perMinute, keyOf = (req) => req.ip) {
  const hits = new Map();
  let windowStart = Date.now();
  return (req, res, next) => {
    const now = Date.now();
    if (now - windowStart >= 60_000) { hits.clear(); windowStart = now; }
    const key = keyOf(req);
    const n = (hits.get(key) ?? 0) + 1;
    hits.set(key, n);
    if (n <= perMinute) return next();
    res.set('Retry-After', String(Math.ceil((windowStart + 60_000 - now) / 1000)));
    res.status(429).json({ jsonrpc: '2.0', error: { code: -32029, message: 'Too many requests' }, id: null });
  };
}

/** Build the HTTP app. `token` enables bearer auth; `allowedHosts` extends the Host-header allowlist. */
export function createHttpApp({ token, allowedHosts = [], host = '127.0.0.1', rateLimit: perMinute = 0, trustProxy = false } = {}) {
  const app = createMcpExpressApp(allowedHosts.length ? { host, allowedHosts: ['localhost', '127.0.0.1', ...allowedHosts] } : { host });
  if (trustProxy) app.set('trust proxy', 1); // real client IP behind the host's load balancer
  // Behind a CDN (Render sits behind Cloudflare) req.ip is the edge server, so prefer the CDN's
  // client-IP header. Cloudflare overwrites it at the edge, so clients cannot spoof it.
  const header = (req, h) => (req.get(h) ?? '').split(',')[0].trim().slice(0, 64);
  const clientKey = trustProxy
    ? (req) => header(req, 'cf-connecting-ip') || header(req, 'true-client-ip') || req.ip
    : (req) => req.ip;
  app.get('/healthz', (req, res) => res.json({
    ok: true,
    ipSource: !trustProxy ? 'socket' : header(req, 'cf-connecting-ip') ? 'cf-connecting-ip' : header(req, 'true-client-ip') ? 'true-client-ip' : 'x-forwarded-for',
  }));
  if (perMinute > 0) app.use('/mcp', rateLimit(perMinute, clientKey));
  if (token) app.use('/mcp', bearerAuth(token));
  app.post('/mcp', async (req, res) => {
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
  const no = (req, res) => res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  app.get('/mcp', no);
  app.delete('/mcp', no);
  return app;
}

/** Read and validate config from env. Returns { config } or { error }. Fails closed when exposed without a token. */
export function loadConfig(env = process.env) {
  const token = env.MCP_AUTH_TOKEN?.trim() || undefined;
  const host = env.HOST?.trim() || '127.0.0.1';
  const allowedHosts = (env.ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean);
  const port = Number(env.PORT ?? 3000);
  const rateLimit = Number(env.RATE_LIMIT ?? 120);
  const trustProxy = env.TRUST_PROXY === '1';
  const exposed = allowedHosts.length > 0 || !LOCAL_HOSTS.includes(host);
  if (token && token.length < 32) return { error: 'MCP_AUTH_TOKEN must be at least 32 characters. Generate one with: npm run token' };
  if (exposed && !token && env.ALLOW_NO_AUTH !== '1')
    return { error: 'Refusing to start: server is exposed (ALLOWED_HOSTS or HOST set) but MCP_AUTH_TOKEN is not set.\nGenerate one with `npm run token`, or set ALLOW_NO_AUTH=1 to run open on purpose.' };
  return { config: { token, host, allowedHosts, port, rateLimit, trustProxy } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { config, error } = loadConfig();
  if (error) { console.error(error); process.exit(1); }
  const app = createHttpApp(config);
  app.listen(config.port, config.host, (err) => {
    if (err) { console.error(err.message); process.exit(1); }
    console.log(`claude-blocks listening on http://${config.host}:${config.port}/mcp (auth: ${config.token ? 'bearer token' : 'OFF'})`);
  });
}
