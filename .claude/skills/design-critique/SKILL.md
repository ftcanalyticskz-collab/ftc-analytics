---
name: design-critique
description: FTC Analytics method for reviewing a design before and after it is built - hierarchy, grid, contrast, UX scenarios, AI-slop check, and a ranked fix list. Use before building a concept (pre-build review of the plan or mock-up) and after building it (post-build review on localhost), and when the user says "САЙТ ЧЕКАП ПРО".
---

# Design critique for FTC Analytics

Review against principles, never taste. Every finding = **what is wrong + where + which principle + why it matters to the user + the exact fix**. Measure what can be measured (contrast, sizes, overflow); do not guess.

Users: FTC students, mentors and scouts checking rankings, matches, records and who qualified — often on a phone at an event. The primary tasks: find a team, compare teams, see who won a match and why, see who qualified.

## A. Before build (plan or mock-up)
1. **Task**: restate what the user asked; confirm it with the user before going on.
2. **Content first**: list the data the block must show, in order of importance. Anything without data behind it is cut.
3. **Hierarchy**: one primary element per screen; name the 1st, 2nd, 3rd thing the eye should hit.
4. **Grid**: 12-column, content edges equal left and right, side column width fixed, sections end level with each other.
5. **States**: loading, empty, error, one item, very many items, long names, missing logo.
6. **Motion plan**: what moves, why, how long (150–400 ms UI, ≤ 900 ms entrances), what happens under reduced motion.
7. **References**: FIRST events site, FTCScout, FTSee, HLTV, Dotabuff, and the motion references in `graphic motion/`. Take ideas, never code or copy.

## B. After build (on localhost, my own browser tab)
1. **5-second test** at 1440 and 375: what is this page, what do I do first?
2. **Hierarchy**: the primary element is the most prominent (Von Restorff); nothing else competes.
3. **Grid & spacing**: equal edges, one spacing scale (4/8 px steps), aligned baselines, symmetric columns.
4. **Typography**: ≤ 10 font sizes on a page; labels ≥ 11 px (12 px on phone); one sans + one mono.
5. **Colour**: one accent; red = red alliance / accent, blue = blue alliance, gold = record only, green/red status only with a label. Count raw colours outside the tokens.
6. **Contrast** (WCAG AA): text ≥ 4.5:1, large text and UI parts ≥ 3:1 — measured.
7. **Interaction**: every clickable thing looks clickable, hover + focus-visible + pressed states, tap targets ≥ 44×44 on phone, feedback < 400 ms.
8. **UX scenarios**: run each primary task end to end (find team → open → open a match → read RP; filter by country → qualified tab). Note every dead end and extra click.
9. **Errors**: console errors, 404/500 requests, horizontal overflow, clipped text, broken images, numbers that disagree between pages.
10. **AI-slop check** (`impeccable` guides `polish`, `distill`, `clarify`, `typeset`, `colorize` — text guides only): decorative gradients, glow, glossy oversized icons, template copy, everything centred, sameness of cards.
11. **Responsive**: 1440, 1024, 375 — nothing hidden that matters, tables become cards on phone.

## C. Prioritise
| Tier | Meaning | Example |
|---|---|---|
| P0 Critical | blocks a task or shows wrong data | first row hidden, wrong count |
| P1 Major | real difficulty or broken standard | contrast fail, phone table unreadable |
| P2 Minor | harmony, consistency | 27 font sizes, 6 radii |
| P3 Polish | nice to have | micro-motion timing |

Report P0 → P3, each with a screenshot or measurement, and end by asking the user which to fix. Fixes go into a concept first, then the user's OK, then the real page.
