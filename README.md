# claude-blocks

Rich response blocks for Claude, as an open-source [MCP App](https://modelcontextprotocol.io/extensions/apps/overview) server.
Claude calls a tool, and the chat renders a card grid, sortable table, comparison, tickable steps or callout instead of plain markdown.

| Tool | Renders |
|---|---|
| `show_explainer` | One-line summary + key points + analogy + example |
| `show_cards` | Grid of cards: icon, title, subtitle, blurb, badge, tags, link |
| `show_compare` | 2-4 options side by side, yes/no/partial values, recommended pick |
| `show_proscons` | Pros vs cons with a bottom-line verdict |
| `show_steps` | Tickable steps with progress count and time estimates |
| `show_timeline` | Vertical timeline of dated events |
| `show_stats` | Big-number tiles with trend arrows |
| `show_chart` | Bar, column, line, area, pie, donut and scatter charts with multiple series, axes, legend and hover values |
| `show_diagram` | Flowcharts, sequence diagrams, mind maps, gantt, state and ER diagrams (Mermaid) |
| `show_formula` | Typeset formulas (KaTeX) with a legend for every symbol and a worked example |
| `show_images` | Real photos and diagrams with credits; also available as `image` on cards, explainers and timelines |
| `show_table` | Sortable table (click a header) |
| `show_callout` | info / warning / tip / success / fact note |
| `show_quiz` | Clickable multiple-choice quiz with explanations and score |

The server sends a usage guide in its MCP `instructions`, so Claude knows which block to pick without any extra setup.

Icons are a built-in set of line icons (`icons.mjs`); tools take an icon *name* such as `bolt` or `shield`. Emoji are stripped from all block content so the output stays clean.

**Images:** pass `image: "Saturn"` (a subject) and the server finds a real picture on Wikipedia, with a credit link, or pass a direct URL from Wikimedia, Unsplash, Imgur, Pexels or GitHub. Other URLs are dropped, so blocks never show broken or invented images.

Real brands get their official logo: pass `logo: "nvidia"` (or any brand name) on cards, compare options, chart bars, stats, timeline events and explainer points. Logos come from [Simple Icons](https://simpleicons.org) (CC0) and are resolved server-side, so the UI makes no extra requests. Some brands (for example Microsoft and OpenAI) are not in Simple Icons; those fall back to `icon`. Logos are trademarks of their owners.

Light and dark mode supported. Clients without MCP Apps support get a plain-text fallback.

## Run

Requires Node 22.9+.

```bash
npm install
npm test
npm start        # http://localhost:3000/mcp  (local only, no auth needed)
```

## Auth

Anything reachable from the internet must use a bearer token:

```bash
npm run token    # writes a random MCP_AUTH_TOKEN to .env (gitignored, mode 600)
npm start        # loads .env; every /mcp request now needs the token
```

Clients send `Authorization: Bearer <token>`. Wrong or missing tokens get `401`.

The server **refuses to start** when it is exposed (`ALLOWED_HOSTS` or a non-local `HOST` is set) without `MCP_AUTH_TOKEN`. Set `ALLOW_NO_AUTH=1` only if you really want an open instance.

| Env var | Purpose |
|---|---|
| `MCP_AUTH_TOKEN` | Bearer token, 32+ chars. Enables auth. |
| `PORT` | Default `3000`. |
| `HOST` | Bind address. Default `127.0.0.1`; use `0.0.0.0` on a PaaS. |
| `ALLOWED_HOSTS` | Extra allowed `Host` headers (comma separated), needed behind a tunnel or proxy. |
| `ALLOW_NO_AUTH` | `1` to allow running exposed without a token. |
| `RATE_LIMIT` | Requests per minute per IP on `/mcp`. Default `120`, `0` disables. |
| `TRUST_PROXY` | `1` behind a host's load balancer so limits use the real client IP. |
## Deploy (24/7)

Both configs run a **public** instance (no token, `ALLOW_NO_AUTH=1`) with per-IP rate limiting (`RATE_LIMIT`, default 120/min) and a `/healthz` check. For a private instance, remove `ALLOW_NO_AUTH` and set `MCP_AUTH_TOKEN` in the host's dashboard.

- **Render:** New -> Blueprint -> select this repo (uses `render.yaml`). Free plan sleeps when idle; Starter is always on.
- **Railway:** New Project -> Deploy from GitHub repo -> select this repo (uses `railway.json`), then Settings -> Networking -> Generate Domain.

Your connector URL is `https://<your-app-domain>/mcp`.

## Use in Claude (web or Desktop)

Claude connects from Anthropic's servers, so `localhost` will not work. You need a public HTTPS URL:

1. Host it (Fly.io, Railway, Render, a VPS) or tunnel it while testing:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ALLOWED_HOSTS=your-subdomain.trycloudflare.com npm start
   ```
2. Claude -> Settings -> Connectors -> **Add custom connector** -> paste `https://YOUR-HOST/mcp`.
3. Authentication: **No sign-in**. Under **Request headers**, add `Authorization` = `Bearer <your token>`.
   Custom connectors need a paid Claude plan.
4. Enable the connector in a chat and ask e.g. "compare Claude Pro vs Max".
5. Optional: install `skill/SKILL.md` as a Claude skill.
## Security

- Bearer-token auth on `/mcp` with constant-time comparison; fails closed when exposed without a token (see **Auth**).
- DNS-rebinding protection: only allowed `Host` headers are accepted.
- Tools are stateless and read-only: they render what they are given and touch no files, network or data.
- The UI renders all text with `textContent` (no HTML injection) and only allows `http(s)` links. Icons and logos come from built-in data, never from tool input markup.
- The UI loads the MCP Apps client from `unpkg.com` (declared in the resource CSP). For production, bundle it and drop that CSP entry.
## Add a block

1. Add an entry to `blocks` in `server.mjs` (zod schema + text fallback).
2. Add a renderer under the same key in `ui.html` (`R.yourblock`).
3. Add a case to `test.mjs`.

## License

MIT
