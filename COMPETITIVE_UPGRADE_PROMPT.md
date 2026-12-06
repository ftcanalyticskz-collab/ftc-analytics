# FTC Analytics — Competitor-Informed Upgrade Prompt

> Drop-in prompt for a coding agent working in this repository.
> Built from a review of every FTC analytics competitor (Dec 2026) and the
> project's own audit (`COMPETITIVE_INTELLIGENCE_AUDIT.md`, `SOURCES.md`,
> `FTC_ANALYTICS_MASTER_SPEC.md`). Paste everything below the line.

---

You are upgrading **FTC Analytics**, an existing Next.js (App Router) + Prisma +
Postgres platform for the FIRST Tech Challenge. **Do not rebuild it.** Inspect
the codebase first, preserve the architecture and every working feature, and
extend it. Prefer the smallest change that fully solves each task; reuse the
components, libraries and design tokens already in the repo instead of adding
dependencies.

## 0. Non-negotiable constraints (read first)

1. **Data: official FIRST only.** The sole sources are the FTC Events API v2.0
   (`ftc-api.firstinspires.org`) and `firstinspires.org`. **Never** read, scrape
   or call FTCScout, Statbotics, Holon, The Orange Alliance, Robolyst, a prior
   rival stats site, or any other third-party FTC API — not in code, scripts or
   schedulers. This is a hard rule with history: a prior rival-site data
   snapshot was removed on 26 Nov 2026 at that author's demand (`SOURCES.md`).
   Every ranking, prediction and advanced stat is **computed here** from
   official results.
2. **Own identity, not a clone.** Learn from competitors' UX and structure, but
   this product keeps its own look and its own metric set. **Do not add EPA,
   CCWM or DPR** — EPA is Statbotics' signature and those three were deliberately
   removed from the ranking as that rival site's signature set. Do not reproduce any
   competitor's page, copy or signature visual 1:1. Rank by the OPR family
   (npOPR, auOPR, teOPR, npAVG) the official data supports, plus our own clearly-
   named derived measures.
3. **Label the provenance of every number.** Official FIRST figures and
   locally-computed estimates must be visually distinguishable (e.g. a `DERIVED`
   / "estimated" marker). Never present a calculated stat as if FIRST published it.
4. **No fake data, no dead controls.** Every button, filter and link must perform
   its action. No placeholder numbers, no non-functional UI.
5. **Keep it fast and responsive.** Desktop, tablet, mobile. Preserve loading
   states, accessibility and performance. Optimize data loading; don't regress it.

## 1. What already exists — extend, don't recreate

The codebase is far more complete than it looks. Confirmed present in `src/`:

- **Rankings:** world / country / region (`leaderboard.ts`, `countryRank.ts`,
  `regionRank.ts`, `countries/`), Team Rating page with OPR-family metric switch.
- **Team profiles:** `teams/[number]`, season evolution (`TeamEvolution`,
  `evolution.ts`), year-over-year (`/api/v1/teams/[team]/yoy`, `season-comparison`).
- **Events:** event pages, **playoff bracket** (`EventBracket.tsx`, `bracket.ts`),
  **advancement** (`EventAdvancement.tsx`, `advancePoints.ts`, `advancedAlready.ts`),
  **awards + awards timeline** (`EventAwards.tsx`, `AwardsTimeline.tsx`),
  **event recap** (`EventRecapPanel.tsx`), scouting (`EventScouting.tsx`,
  `scouting.ts`), performance (`EventPerformance.tsx`).
- **Matches:** score breakdown (`MatchScoreDialog.tsx`, `ScoreBreakdownTable`),
  match calculator (`MatchCalculator.tsx`), forecast (`/api/forecast-check`).
- **OPR engine:** least-squares OPR split by phase, in-house (`opr.ts`,
  `seasonScan.ts`); records (`records/`, `recordMarks.ts`).
- **Simulator:** alliance simulator (`AllianceSimulator.tsx`, `simulator.ts`).
- **Shareable graphics:** recap + social image routes already generate them
  (`/api/recap/*`, `/api/post/*` — season / event / week / leaderboard / rookies…).

**Before building anything, grep for it.** If it exists, improve it; don't duplicate.

## 2. The competitive landscape — borrow strengths, keep our identity

Reference only; respect §0. For each, take the *idea*, build it our way on FIRST data.

- **FTCScout (ftcscout.org)** — the depth benchmark. Strength: per-metric **world
  rank + percentile** context on team "Quick Stats"; Season Records; clean stat
  density. *Borrow:* percentile/context beside each of our OPR-family numbers;
  richer Season Records. *Avoid:* its API; its stat names as identity.
- **Statbotics (statbotics.io)** — prediction/modeling benchmark. Strength: live
  **event simulation** (projected ranking points, tiebreakers), **match breakdown
  with component-level predictions**, win probabilities. *Borrow:* our own
  win-probability + event-outcome simulation, built on our OPR-family, with
  honest error bars. *Avoid:* the EPA metric and brand entirely.
- **Rival stats site (sensitive relationship — name withheld)** — presentation/storytelling benchmark. Strength:
  auto-generated **shareable graphics**, **country/regional framing**, Advancement
  Report (QUAL/ALLIANCE/PLAYOFF/AWARD/TOTAL), "Teams to Watch", weekly cadence,
  Global Rookie Leaderboard. *Borrow:* keep improving our own recap/post image
  pipeline and country-level narrative. *Avoid:* copying its layout, metrics or
  visual identity — relationship is sensitive.
- **Robolyst (robolyst.org)** — transparency + breadth benchmark. Strength:
  **a published "how each metric is computed and where it misleads" page**, a
  **stated prediction accuracy** (~70% on unseen matches), team comparison,
  consistency / "luck from schedule" measures, watchlist across events. *Borrow:*
  a **Methodology page** documenting every formula and its limits (the audit asks
  for this), consistency + schedule-luck measures, and publishing our win-prob
  accuracy. *Avoid:* its team-ops scope (notebooks, finance) — out of our lane.
- **FTC Tracker (ftctracker.org / iOS)** — scouting UX. Strength: **team
  comparison** (several teams side by side, best-performer highlighting), **CSV
  export**, note templates. *Borrow:* a multi-team comparison view and CSV export
  of any table.
- **PickListFTC (picklistftc.com)** — alliance-selection pick lists. *Borrow:*
  a pick-list / alliance-selection aid layered on our scouting + OPR.
- **Holon (holonftc.org)** — could not inspect (JS-only, no readable content);
  revisit directly before relying on it.

## 3. Priorities (ranked) — do them in order, one at a time

**P0 — Data pipeline + deploy (blocker; nothing else is visible without it).**
The live site and local DB currently have **no ranking data for any season**
(`team_stats` exists, marked `DERIVED`, but is unfilled), and `ftcanalytics.kz`
has returned 404 with zero Vercel projects. Build/verify the **nightly scan**
that walks every event of a season through the official API into the DB, and get
a working deploy with a real database. Until this runs, every page shows dashes.

**P1 — Methodology + provenance (cheap, high trust).** Add a Methodology page
documenting every computed formula (OPR family, any new measure) and its limits,
and make the official-vs-`DERIVED` distinction visible on every stat surface.

**P2 — Team comparison + CSV export.** Multi-team side-by-side (OPR family,
record, events, awards, trends) with best-value highlighting; CSV export on the
comparison and the ranking tables.

**P3 — Our own prediction layer.** Win probability for upcoming matches and an
event simulation (projected RP / finish) from the OPR family, each shown with an
error margin and backed by a **published accuracy figure** we actually measure.

**P4 — Analytics depth from the audit.** Rank **movement** (places gained/lost)
in tables; **consistency** and **schedule-luck** measures; cross-season OPR
**normalization** caveat; simulator **save / restore / share**; the Partner
Finder's "why this partner" explanation; formula **unit tests** on a fixed match
set (the audit flags all of these as genuinely missing).

Pick the top undone item, implement it end to end (data → API → UI → mobile →
test), verify in the browser, then move on. Don't batch.

## 4. Design direction

Keep the existing identity, tightened: Vercel/ChatGPT-grade minimalism, modern
dark UI, clean typography, subtle borders, carefully designed cards and tables,
professional data viz, consistent spacing, restrained motion. Use the existing
design tokens and components. Avoid generic dashboard templates, heavy gradients,
oversized cards and gratuitous animation. It must read as a serious analytics
product, not a template.

## 5. Process

1. Audit the codebase for the feature before touching it (§1).
2. Confirm the official API already exposes the data you need (§0).
3. Implement the one prioritized item fully; label provenance (§0.3).
4. Make it responsive and accessible; keep loading/error states.
5. Verify in the running app (not just types) and test existing + new paths.
6. Fix regressions and visual inconsistencies before reporting.

Deliver real, working functionality with excellent UX and reliable data over
adding more features. When a task is done, say what is official vs computed,
what you verified, and what remains.
