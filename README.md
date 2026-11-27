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
| `show_chart` | Animated horizontal bar chart |
| `show_table` | Sortable table (click a header) |
| `show_callout` | info / warning / tip / success / fact note |
| `show_quiz` | Clickable multiple-choice quiz with explanations and score |

The server sends a usage guide in its MCP `instructions`, so Claude knows which block to pick without any extra setup.

Icons are a built-in set of line icons (`icons.mjs`); tools take an icon *name* such as `bolt` or `shield`. Emoji are stripped from all block content so the output stays clean.

Real brands get their official logo: pass `logo: "nvidia"` (or any brand name) on cards, compare options, chart bars, stats, timeline events and explainer points. Logos come from [Simple Icons](https://simpleicons.org) (CC0) and are resolved server-side, so the UI makes no extra requests. Some brands (for example Microsoft and OpenAI) are not in Simple Icons; those fall back to `icon`. Logos are trademarks of their owners.

Light and dark mode supported. Clients without MCP Apps support get a plain-text fallback.

## Run

```bash
npm install
npm test
npm start        # http://localhost:3000/mcp
```

## Use in Claude (web or Desktop)

Claude connects from Anthropic's servers, so `localhost` will not work. You need a public HTTPS URL:

1. Host it (Fly.io, Railway, Render, a VPS) or tunnel it while testing (`cloudflared tunnel --url http://localhost:3000`). Behind a tunnel or proxy, start the server with `ALLOWED_HOSTS=your-host.example.com npm start` or requests get a 403 from the SDK's DNS-rebinding protection.
2. Claude -> Settings -> Connectors -> **Add custom connector** -> paste `https://YOUR-HOST/mcp`.
   Custom connectors need a paid Claude plan.
3. Enable the connector in a chat and ask e.g. "compare Claude Pro vs Max as a comparison block".
4. Optional: install `skill/SKILL.md` as a Claude skill so Claude picks the right block on its own.

## Security

- **No authentication.** Anyone who finds your URL can call the tools. They are stateless and read-only (they echo what they are given), but add auth before sharing a public instance.
- The UI renders all content with `textContent` (no HTML injection) and only allows `http(s)` links.
- The UI loads the MCP Apps client from `unpkg.com` (declared in the resource CSP). For production, bundle it and drop that CSP entry.

## Add a block

1. Add an entry to `blocks` in `server.mjs` (zod schema + text fallback).
2. Add a renderer under the same key in `ui.html` (`R.yourblock`).
3. Add a case to `test.mjs`.

## License

MIT
