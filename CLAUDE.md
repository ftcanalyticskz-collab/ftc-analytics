# FTC Analytics — working rules

Statistics site for the FIRST Tech Challenge (Next.js 15, Prisma, Tailwind). All site-facing text is English. Data comes only from the official FIRST Tech Challenge Events API; never invent numbers.

## Order of work for any UI, frontend or animation task

1. **Understand** — restate the task and ask the user whether it is understood correctly. Do not build before the answer.
2. **Research** — design and motion references (FIRST events site, FTCScout, FTSee, HLTV, Dotabuff, `graphic motion/` videos), palette, the data to show.
3. **Review the plan** — `design-critique` skill, part A (before build).
4. **Concept** — build it at a separate concept address (e.g. `?concept`), at least 9/10, checked at 1440 / 1024 / 375. Mark what changed (the "What's changed" list in the concept banner).
5. **Review the build** — `design-critique` skill, part B (after build), then the user says OK or what to change.
6. **Real page** — only after the user's OK. Verify on localhost; never push without the user's explicit OK.

## Skills and how to use them

- **Components**: `shadcn/ui` + Tailwind CSS as the base for React components, customised to the project's strict visual system (dark canvas, hairline borders, one red accent `#eb6263`, red/blue alliance colours, Inter + JetBrains Mono). The current front page, team page, countries and about pages are a hand-written HTML template (`src/concept/template.html`) with its own CSS tokens; keep those tokens, do not mix shadcn into that template.
- **Architecture and audit**: check pages against `web-design-guidelines` (Vercel).
- **AI-slop cleanup**: apply the text guides of `impeccable` — `polish`, `distill`, `clarify`, `typeset`, `colorize`.
  - **Security rule:** use ONLY the text guides (`reference/*.md`) of `impeccable`. Never run its `scripts/impeccable` launcher or `engine` binary, never let it download anything, and never install its hooks.
- **Motion graphics**: `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-react`, `gsap-performance`. Respect `prefers-reduced-motion`.
- **3D**: `threejs-3d` (project rules: budget, light, cursor, fallback) together with the global `threejs-*` skills for the API.
- **Full audit**: "САЙТ ЧЕКАП ПРО" = `design-critique` + `web-design-guidelines` + `design-taste-frontend`, every page at 1440 / 1024 / 375, ranked report, change nothing until the user picks.

## Style

Our own style, never "AI slop": no decorative gradients or glow, no glossy oversized icons, no template marketing copy, no everything-centred card templates. Data first, precise alignment, restraint.

## Do not

- Commit `.env*`, `.claude/launch.json`, `.claude/settings.local.json` or anything with secrets; never print the database URL or tokens.
- Copy code from FTCScout (GPL-3.0) or republish FIRST championship photos.
- Run two dev servers from the same folder (they share `.next` and break each other).
