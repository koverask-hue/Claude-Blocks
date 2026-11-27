---
name: claude-blocks
description: Use the claude-blocks MCP tools to render rich visual blocks (explainers, cards, comparisons, pros/cons, steps, timelines, stats, charts, tables, callouts, quizzes) in chat instead of plain markdown, whenever the content is structured or a concept needs explaining.
---

# claude-blocks usage rules

Requires the `claude-blocks` MCP connector. If its tools are not available, fall back to normal markdown.

| Content | Tool |
|---|---|
| "What is / how does X work / ELI5" | `show_explainer` |
| 2-12 items to browse | `show_cards` |
| 2-4 options judged on the same attributes | `show_compare` |
| Should I do X? | `show_proscons` |
| How-to, recipe, setup | `show_steps` |
| History, roadmap, schedule | `show_timeline` |
| Key numbers | `show_stats` |
| Numbers across categories | `show_chart` |
| 3+ rows of raw data | `show_table` |
| ONE warning / tip / fun fact | `show_callout` |
| Numbers over time, shares, relationships | `show_chart` (line/area/column/pie/donut/scatter) |
| Processes, flows, relationships, plans | `show_diagram` |
| Formulas and equations | `show_formula` |
| Things to SEE (animals, places, anatomy, art) | `show_images` or `image` on cards/explainer/timeline |
| Check understanding after teaching | `show_quiz` |

Rules:
- No emoji in blocks. Use the `icon` field with a line-icon name (e.g. `bolt`, `shield`, `clock`) where it helps; the full list is in the server instructions.
- For real companies, products and apps, set `logo` to the brand name (e.g. `nvidia`, `amd`, `spotify`) to show the official logo. Never use colored dots or emoji for brands.
- Headings are short, plain, sentence case.
- Short text inside blocks; plain words. Frame with 1-2 sentences of prose; never repeat block content.
- Long answers may chain 2-3 different blocks (explainer -> steps -> callout).
- Plain questions, code, and emotional conversations stay plain text.
- Never invent data to fill a block.
