# FTC Team Command Center

Competition intelligence for **one** FTC team, during a competition. Not a scouting
database and not an events browser: you give it a team number and it answers the
question a drive team actually has between matches --

> What is happening with my team right now?

```
32728  ->  team -> current event -> standings -> schedule -> results
       ->  next match -> partners -> opponents
       ->  team intelligence -> match intelligence -> strategy
       ->  playoff projection -> command center
```

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:3000 and enter a team number. Nothing else is required --
no API key and no database.

## Input methods

| Method | Example |
| --- | --- |
| Team number | `32728` |
| FIRST team URL | `https://ftc-events.firstinspires.org/team/32728` |
| Uploaded schedule | PNG, JPG, JPEG, WEBP, PDF |

## Routes

| Route | What it is |
| --- | --- |
| `/` | Search, pipeline overview, schedule upload |
| `/team/[team]` | The full Command Center |
| `/team/[team]?event=CODE&match=KEY` | Pin a specific event or focus a specific match |
| `/driver/[team]` | Driver Mode -- the five-second read, self-refreshing |
| `/api/command-center?team=32728` | The whole payload as JSON |
| `/api/upload-schedule` | `multipart/form-data` with `file` (and optional `team`) |

## Data sources and who owns what

One source only: official FIRST. Nothing is read from any third-party FTC site.
See `SOURCES.md` for the full list and for what has no official equivalent.

**FTC Events** (`https://ftc-api.firstinspires.org`) owns official rankings,
schedules, results, awards and alliance selection.

**Analytics are computed here** from those official results -- OPR, npOPR and
the per-phase OPRs in `src/lib/opr.ts`, checked by `scripts/check-opr.mjs`.
Season-wide figures FIRST does not publish (world rank, season records) are
shown as unavailable rather than taken from elsewhere.

**Derived here**: Power Score, alliance synergy, win probability, playoff odds
and the coaching plan. Every one of these is badged `Derived` in the UI.

FTC Events needs credentials. Without them the app still runs: official records
come from the official API only, so without credentials **awards** and
**alliance-selection** detail become unavailable. The Data Pipeline panel says
so explicitly rather than quietly rendering zeros.

### Getting FTC Events credentials

FIRST issues them per person, by email -- they cannot be provisioned
programmatically.

1. Go to <https://ftc-events.firstinspires.org/services/API> and use
   **Register for API Access**.
2. FIRST emails you a username and an authorization token.
3. Put both in `.env`:

   ```bash
   FTC_EVENTS_USERNAME=your-username
   FTC_EVENTS_TOKEN=the-token-from-the-email
   ```

4. Verify them before trusting the dashboard:

   ```bash
   npm run check:ftc-events
   ```

   This probes every endpoint the app uses and distinguishes the three failure
   modes that otherwise look identical: a rejected credential (401), a wrong
   path (404), and `200` with an empty list -- which the API also returns when a
   parameter is subtly wrong, and which is indistinguishable from an event that
   simply has no data published yet.

Two conditions come with the API, both honoured in the UI footers: FIRST asks
that applications link back to the API page, and **the data may not be used for
commercial purposes**.

### Notes on the v2.0 API, learned the hard way

The OpenAPI spec at `https://ftc-events.firstinspires.org/swagger/v2.0/swagger.json`
documents paths and parameters but **no response schemas**, so field names have
to be confirmed against a client known to work against it.

- `tournamentLevel` takes **`Qualification`** and **`Playoff`**, spelled out in
  full -- not the `qual` / `playoff` that the sibling FRC Events API accepts.
  A wrong value does not error; the endpoint returns an empty list, so the
  dashboard would silently fall back to the mirror. The client tries the long
  form first and the short form as a fallback.
- Team awards live at `/{season}/awards/{teamNumber}`, not
  `/{season}/awards/team/{teamNumber}`.
- The award payload field is `fullTeamName`, not `fullName`.

## Configuration

Copy `.env.example` to `.env`. Every value is optional.

```bash
cp .env.example .env
```

| Variable | Effect when unset |
| --- | --- |
| `FTC_EVENTS_USERNAME` / `FTC_EVENTS_TOKEN` | No official data at all: the site has no other source |
| `DATABASE_URL` | Runs on an in-process cache; nothing is persisted |
| | (set here to the portable server on loopback:5433) |
| `FTC_SEASON` | Auto-detected (rolls over on 1 August) |
| `NEXT_PUBLIC_DEFAULT_TEAM` | `32728` |
| `LIVE_TTL_SECONDS` / `STATIC_TTL_SECONDS` | `45` / `900` |

### PostgreSQL

Set `DATABASE_URL` and push the schema:

```bash
npm run db:push
```

Every table then fills on each cache miss: official records (events, matches,
match_teams, rankings, awards, event_results), analytics (team_stats), and
derived intelligence (team_dossiers, alliance_analysis, match_analysis,
win_predictions, playoff_predictions), plus uploads and sync_logs.

#### The portable server on this machine

This checkout is wired to a self-contained PostgreSQL 17.11 that needs no admin
rights and installs no Windows service. Binaries and the data cluster live in
`%LOCALAPPDATA%tc-command-center-pg` -- deliberately outside the OneDrive
folder, so a ~1 GB database tree is never uploaded to the cloud. It listens on
loopback port **5433**, so it cannot collide with a standard PostgreSQL on 5432.

```bash
npm run db:start     # start it (survives closing the shell)
npm run db:status    # is it up?
npm run db:stop      # stop it
npm run db:psql      # open a psql shell on the app database
npm run db:reset     # drop and recreate the database, then db:push
```

`npm run db:start` launches the server through a hidden, fully detached
process. That detail matters on Windows: a server sharing your console also
receives its console-control events, and a stray Ctrl+C takes the whole cluster
down with `STATUS_CONTROL_C_EXIT`.

To move it elsewhere, or to point the scripts at an existing extracted copy, set
`FTC_PG_HOME` (and `FTC_PG_PORT`). To remove it completely, stop it and delete
that one folder.

#### Using a different PostgreSQL

Nothing is tied to the portable server -- point `DATABASE_URL` at any
PostgreSQL (Neon, Supabase, Docker, a system install) and run `npm run db:push`.
The `db:*` scripts above are only for the portable one.

## How the numbers are computed

**Power Score (0-100)** -- 30% EPA, 25% win rate, 20% average score, 15%
reliability, 10% recent form. Each component is normalized against the field at
the event rather than a fixed scale, because 150 points means something
different in each game year. Components with no data are dropped and the
remaining weights renormalized; the panel reports how much of the formula was
actually backed by data. Tiers: 90+ Elite, 80+ Strong, 70+ Competitive, 60+
Average, below 60 Developing.

**EPA** -- removed. It was derived from a third party's world rank, and FIRST
publishes no season-wide ranking, so there is nothing honest to derive it from.

**Reliability** -- `1 - (standard deviation / mean)` of the team's own match
scores at the event, computed from the official results.

**Recent form** -- the last five matches, weighted toward the newest, with each
result adjusted by the strength of the opposition faced.

**Match prediction** -- expected alliance score is summed OPR (what OPR is built
for). Win probability is the probability one normal distribution exceeds the
other, with alliance variance derived from each robot's reliability, so two
volatile robots produce a prediction closer to a coin flip than two metronomes
with the same expected scores. Win rate and recent form apply a capped
adjustment on top.

**Playoff projection** -- every unplayed qualification match is simulated 3,000
times from the participating robots' output and reliability, ranking points are
awarded under the current rules and the standings rebuilt, giving a distribution
of final ranks. Selection odds model being *picked*, not just ranking well.
For an event that is already over, the panel reports the recorded outcome
instead of a prediction.

**Season-agnostic scoring** -- FTC renames every scoring element each year. The
app normalizes on the keys FIRST keeps stable (`autoPoints`, `teleopPoints`,
`totalPoints`) and discovers the endgame share from the driver-controlled keys
by name, so a new game year needs no code change.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · TailwindCSS · Framer Motion ·
Recharts · Prisma · PostgreSQL · tesseract.js · pdf-parse

```bash
npm run typecheck   # tsc --noEmit
npm run build       # production build
npm run db:push     # apply the Prisma schema
npm run db:start    # start the local PostgreSQL

npm run check:ftc-events          # validate FTC Events credentials
npm run check:ftc-events 19163    # ...for another team
```

## Persistence notes

**A snapshot is authoritative for the event it describes.** Rankings and awards
are replaced wholesale on each sync, because a team can legitimately leave a
schedule (withdrawal, merged division) and a pure upsert would never clean that
up.

**Matches are upserted, not replaced.** A match row is the parent of its
`win_prediction` and `match_analysis`, so recreating the schedule on every sync
would discard every prediction the engine has ever stored. Only the per-match
line-up is replaced, since surrogates and backup robots do change.

**The write is awaited, not fired-and-forgotten.** On a serverless host the
function can be frozen the instant the response is sent, which silently drops a
detached write.

**Persistence never breaks a request.** Every write is wrapped so a database
failure degrades to cache-only operation; the Data Pipeline panel reports it as
a skipped step rather than failing the page a drive team is reading.

**`awards` stays empty without FTC Events credentials** -- that table is fed
only by the official API, which is also the one thing no other source
cannot substitute for.
