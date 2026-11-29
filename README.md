<div align="center">

# Claude Blocks

**Make Claude answer with real UI: charts, diagrams, images, comparisons and quizzes, instead of walls of markdown.**

An open-source [MCP App](https://modelcontextprotocol.io/extensions/apps/overview). Add one URL to Claude and it starts showing its answers.

[![License: MIT](https://img.shields.io/badge/license-MIT-c6613f)](LICENSE)
[![MCP App](https://img.shields.io/badge/MCP-App-1f1e1d)](https://modelcontextprotocol.io/extensions/apps/overview)
[![Blocks](https://img.shields.io/badge/blocks-14-3a6fa8)](#all-blocks)
[![Free public server](https://img.shields.io/badge/public%20server-free-3d8a5a)](#add-it-to-claude-in-30-seconds)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.png">
  <img src="docs/screenshots/hero-light.png" width="696" alt="Claude Blocks: an AMD vs NVIDIA comparison with real logos, and a multi-series line chart">
</picture>

</div>

## Add it to Claude in 30 seconds

1. In Claude (web or desktop): **Settings → Connectors → Add custom connector**
2. Paste this URL and choose **No sign-in**:
   ```
   https://claude-blocks.onrender.com/mcp
   ```
3. Start a new chat and try one of these:
   - *"AMD vs NVIDIA for a new GPU"*
   - *"Explain how the heart works, with a picture, then quiz me"*
   - *"Chart smartphone sales by brand since 2019"*
   - *"What happens when I open a website? Show a diagram"*

That's it. No account, no API key, nothing to install. Claude picks the right block by itself.

> [!NOTE]
> The free public server sleeps after 15 idle minutes, so the very first answer after a break can take about 50 seconds. [Host your own](#host-your-own) for instant responses.

## Why

Plain chat formatting is great for prose and bad at everything visual. Claude Blocks gives Claude a proper toolbox:

- **See it, don't read it.** Real photos and diagrams (found on Wikipedia, with credits), real brand logos, real charts.
- **Charts that actually work.** Line, area, column, bar, pie, donut and scatter, with several series, axes, a legend and hover values.
- **Diagrams from a sentence.** Flowcharts, sequence diagrams, mind maps, gantt charts, state and ER diagrams.
- **Built for learning.** Explainers with analogies, typeset formulas with a legend for every symbol, tickable steps, clickable quizzes.
- **Looks native.** Calm design, line icons instead of emoji, light and dark mode, works on phones.
- **Safe by design.** Read-only tools, no HTML injection, only trusted image hosts, rate limiting.

## All blocks

<table>
<tr>
<td width="50%"><b>Explainer</b>: summary, key points, analogy, picture<br><img src="docs/screenshots/explainer.png" alt="Explainer block about the heart with a real image"></td>
<td width="50%"><b>Images</b>: real pictures, credited<br><img src="docs/screenshots/images.png" alt="Gallery of Jupiter, Saturn and Uranus"></td>
</tr>
<tr>
<td><b>Diagram</b>: Mermaid, themed to match<br><img src="docs/screenshots/diagram.png" alt="Sequence diagram of a web request"></td>
<td><b>Formula</b>: typeset math with a symbol legend<br><img src="docs/screenshots/formula.png" alt="Kinetic energy formula with legend and example"></td>
</tr>
<tr>
<td><b>Chart</b>: 7 types, multi-series, hover values<br><img src="docs/screenshots/chart-donut.png" alt="Donut chart of global electricity sources"></td>
<td><b>Cards</b>: with images, badges, tags, links<br><img src="docs/screenshots/cards.png" alt="Cards of dog breeds with photos"></td>
</tr>
<tr>
<td><b>Timeline</b>: dated events, optional pictures<br><img src="docs/screenshots/timeline.png" alt="Timeline of the race to the Moon"></td>
<td><b>Quiz</b>: clickable, explains the answer<br><img src="docs/screenshots/quiz.png" alt="Answered multiple-choice quiz"></td>
</tr>
<tr>
<td><b>Steps</b>: tick them off as you go<br><img src="docs/screenshots/steps.png" alt="Checklist of deployment steps"></td>
<td><b>Pros & cons</b>: with a bottom line<br><img src="docs/screenshots/proscons.png" alt="Pros and cons of renting"></td>
</tr>
<tr>
<td colspan="2"><b>Stats</b>: big numbers with trends and logos<br><img src="docs/screenshots/stats.png" width="560" alt="Stat tiles for NVIDIA, AMD and Intel"></td>
</tr>
</table>

Also: **Comparison** (2-4 options side by side, recommended pick), **Table** (sortable), **Callout** (tip, warning, info, success, fact).

| Tool | Renders |
|---|---|
| `show_explainer` | One-line summary, key points, analogy, example, optional image |
| `show_cards` | Grid of cards: image, icon or logo, title, subtitle, blurb, badge, tags, link |
| `show_compare` | 2-4 options side by side, yes/no/partial values, recommended pick |
| `show_chart` | Bar, column, line, area, pie, donut and scatter charts |
| `show_diagram` | Flowchart, sequence, mindmap, timeline, gantt, state, ER, class, quadrant (Mermaid) |
| `show_formula` | Typeset formula (KaTeX), symbol legend, worked example |
| `show_images` | 1-6 real pictures with captions and credits |
| `show_stats` | Big-number tiles with trend arrows |
| `show_timeline` | Dated events with optional images |
| `show_steps` | Tickable steps with progress and time estimates |
| `show_proscons` | Pros vs cons with a verdict |
| `show_quiz` | Multiple choice with explanations and a score |
| `show_table` | Sortable table |
| `show_callout` | One key tip, warning or takeaway |

## How it works

- Each block is an MCP tool. Claude calls it with structured data; the chat renders a sandboxed UI ([MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview)). Clients without MCP Apps get a plain-text fallback.
- The server sends a usage guide through MCP `instructions`, so Claude knows when to show a chart, a diagram or a picture, without any prompt from you.
- **Images:** Claude names a subject (`image: "Saturn"`) and the server finds a real picture on Wikipedia. Direct URLs are accepted only from Wikimedia, Unsplash, Imgur, Pexels and GitHub; anything else is dropped, so there are no broken or made-up images.
- **Logos:** `logo: "nvidia"` shows the official logo from [Simple Icons](https://simpleicons.org) (CC0), resolved server-side. Logos are trademarks of their owners.
- **Icons:** a built-in set of ~75 line icons. Emoji are stripped from all block content.

## Host your own

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/koverask-hue/Claude-Blocks)

One click deploys a public instance from `render.yaml` (free plan, rate limited). Your connector URL is `https://<your-app>.onrender.com/mcp`. Railway works too (`railway.json`).

Or run it locally (Node 22.9+):

```bash
npm install
npm test
npm start        # http://localhost:3000/mcp
```

Claude connects from Anthropic's servers, so `localhost` will not work in Claude itself. Deploy it, or tunnel it while testing:

```bash
cloudflared tunnel --url http://localhost:3000
ALLOWED_HOSTS=your-subdomain.trycloudflare.com MCP_AUTH_TOKEN=... npm start
```

### Private instance (bearer token)

```bash
npm run token    # writes a random MCP_AUTH_TOKEN to .env (gitignored, mode 600)
npm start        # every /mcp request now needs: Authorization: Bearer <token>
```

In Claude, add the header under the connector's **Request headers**. The server **refuses to start** when exposed (`ALLOWED_HOSTS` or a non-local `HOST`) without a token, unless you set `ALLOW_NO_AUTH=1` on purpose.

| Env var | Purpose |
|---|---|
| `MCP_AUTH_TOKEN` | Bearer token, 32+ chars. Enables auth. |
| `PORT` | Default `3000`. |
| `HOST` | Bind address. Default `127.0.0.1`; use `0.0.0.0` on a PaaS. |
| `ALLOWED_HOSTS` | Extra allowed `Host` headers (comma separated), for tunnels and proxies. |
| `ALLOW_NO_AUTH` | `1` to run exposed without a token (public instance). |
| `RATE_LIMIT` | Requests per minute per client on `/mcp`. Default `120`, `0` disables. |
| `TRUST_PROXY` | `1` behind a load balancer/CDN so limits use the real client IP. |

## Security

- Tools are read-only and stateless. The only outbound request is the Wikipedia image lookup (4 s timeout, cached).
- The UI renders text with `textContent` (no HTML injection), allows only `http(s)` links, and loads images only from allow-listed hosts (enforced by the MCP Apps CSP).
- Mermaid runs with `securityLevel: "strict"`; KaTeX runs with `trust: false`.
- Optional bearer auth with constant-time comparison; per-client rate limiting; DNS-rebinding protection.
- The UI loads the MCP Apps client, Mermaid and KaTeX from `unpkg.com` at pinned versions.

## Contributing

Ideas and PRs welcome, especially new blocks. To add one:

1. Add an entry to `blocks` in `server.mjs` (zod schema + text fallback).
2. Add a renderer under the same key in `ui.html` (`R.yourblock`).
3. Add a case to `test.mjs` and run `npm test`.

If Claude Blocks makes your chats better, a ⭐ helps other people find it.

## License

MIT
