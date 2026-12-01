import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMatch } from '@/lib/event';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { isKnownSeason } from '@/lib/seasons';
import { PageHeader } from '@/components/PageHeader';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { ScoreDetail } from '@/components/ScoreDetail';
import { TeamAvatar } from '@/components/TeamAvatar';
import { Badge, Panel, cx, fmt } from '@/components/ui';
import type { AllianceColor, MatchScoreBreakdown } from '@/lib/types';

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;

interface PageProps {
  params: Promise<{ lang: string; season: string; code: string; key: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { season, code, key } = await params;
  const found = await getMatch(Number.parseInt(season, 10), code, decodeURIComponent(key));
  return { title: found ? `${found.match.label} — ${found.page.event.name}` : code };
}

export default async function MatchPage({ params }: PageProps) {
  const { lang: routeLang, season: seasonParam, code, key } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isFinite(season) || !isKnownSeason(season)) notFound();

  const [{ t }, found] = await Promise.all([
    getShellContext(season, isLang(routeLang) ? routeLang : undefined),
    getMatch(season, code, decodeURIComponent(key)),
  ]);
  if (!found) notFound();

  const { page, match } = found;
  const { event, teams } = page;

  const byTeam = new Map(teams.map((row) => [row.teamNumber, row]));
  const redTeams = match.participants.filter((p) => p.alliance === 'red');
  const blueTeams = match.participants.filter((p) => p.alliance === 'blue');

  const redWon = match.red.total !== null && match.blue.total !== null && match.red.total > match.blue.total;
  const blueWon = match.red.total !== null && match.blue.total !== null && match.blue.total > match.red.total;

  return (
    <main className="px-3 py-5 sm:px-5">
      <Breadcrumbs
        items={[
          { label: t.nav.events, href: `/${season}/events` },
          { label: event.name, href: `/${season}/events/${code}` },
          { label: match.label },
        ]}
      />

      <PageHeader
        eyebrow={
          <>
            <LocaleLink href={`/${season}/events/${code}`} className="chip transition hover:border-crimson/50 hover:text-crimsonText">
              {'←'} {event.name}
            </LocaleLink>
            <Badge tone="neutral">{match.level}</Badge>
            {match.field && <span className="chip">{match.field}</span>}
          </>
        }
        title={match.label}
        subtitle={match.scheduledAt ? new Date(match.scheduledAt).toUTCString() : undefined}
      />

      {/* Scoreboard */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <AllianceCard
          color="red"
          title={t.event.redAlliance}
          score={match.red}
          won={redWon}
          winnerLabel={t.event.winner}
          teams={redTeams.map((p) => ({ number: p.teamNumber, name: p.teamName }))}
          rows={byTeam}
          season={season}
          t={t}
        />
        <AllianceCard
          color="blue"
          title={t.event.blueAlliance}
          score={match.blue}
          won={blueWon}
          winnerLabel={t.event.winner}
          teams={blueTeams.map((p) => ({ number: p.teamNumber, name: p.teamName }))}
          rows={byTeam}
          season={season}
          t={t}
        />
      </div>

      {/* Score breakdown */}
      <Panel title={t.event.finalScore} bodyClassName="p-0">
        <table className="w-full text-left text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              {/* The first column absorbs the width, so the two score columns
                  stay next to the label instead of at the far edge. */}
              <th className="w-full px-3 py-2 font-semibold" />
              <th className="w-28 px-3 py-2 text-right font-semibold text-allianceRed">{t.event.redAlliance}</th>
              <th className="w-28 px-3 py-2 text-right font-semibold text-allianceBlue">{t.event.blueAlliance}</th>
            </tr>
          </thead>
          <tbody className="nums divide-y divide-hairline">
            <Row label={t.event.auto} red={match.red.auto} blue={match.blue.auto} />
            <Row label={t.event.teleop} red={match.red.teleop} blue={match.blue.teleop} />
            <Row label={t.event.endgame} red={match.red.endgame} blue={match.blue.endgame} />
            <Row label={t.event.penalties} red={match.red.penalty} blue={match.blue.penalty} tone="scarlet" />
            <Row label={t.event.earnedRow} red={match.red.totalNoPenalty} blue={match.blue.totalNoPenalty} strong />
            <Row label={t.event.finalScore} red={match.red.total} blue={match.blue.total} strong />
          </tbody>
        </table>
      </Panel>

      {/* Then what made up those totals, in this season's own terms. */}
      <div className="mt-4">
        <ScoreDetail red={match.red} blue={match.blue} t={t} />
      </div>
    </main>
  );
}

function Row({
  label,
  red,
  blue,
  strong,
  tone,
}: {
  label: string;
  red: number | null;
  blue: number | null;
  strong?: boolean;
  tone?: 'scarlet';
}) {
  return (
    <tr>
      <td className="px-3 py-2 text-muted">{label}</td>
      <td className={cx('px-3 py-2 text-right', strong ? 'font-bold text-ink' : tone === 'scarlet' ? 'text-scarlet' : 'text-muted')}>
        {fmt(red, 0)}
      </td>
      <td className={cx('px-3 py-2 text-right', strong ? 'font-bold text-ink' : tone === 'scarlet' ? 'text-scarlet' : 'text-muted')}>
        {fmt(blue, 0)}
      </td>
    </tr>
  );
}

function AllianceCard({
  color,
  title,
  score,
  won,
  winnerLabel,
  teams,
  rows,
  season,
  t,
}: {
  color: AllianceColor;
  title: string;
  score: MatchScoreBreakdown;
  won: boolean;
  winnerLabel: string;
  teams: { number: number; name: string | null }[];
  rows: Map<number, { rank: number | null; wins: number; losses: number; ties: number; opr: number | null; name: string | null }>;
  season: number;
  t: { event: { finalRank: string } };
}) {
  return (
    <section
      className={cx(
        'rounded-xl border p-4',
        color === 'red' ? 'border-allianceRed/40 bg-allianceRed/5' : 'border-allianceBlue/40 bg-allianceBlue/5',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cx('label', color === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}>{title}</span>
        {won && <Badge tone="flare">{winnerLabel}</Badge>}
      </div>

      <div className={cx('nums mt-1 text-5xl font-bold tracking-tight', won ? 'text-blush' : 'text-ink')}>
        {score.total ?? '--'}
      </div>

      <ul className="mt-3 space-y-2 border-t border-hairline pt-3">
        {teams.map((team) => {
          const row = rows.get(team.number);
          return (
            <li key={team.number} className="flex items-center justify-between gap-2">
              <LocaleLink
                href={`/${season}/teams/${team.number}`}
                className="flex min-w-0 items-center gap-2 transition hover:text-crimsonText"
              >
                <TeamAvatar teamNumber={team.number} season={season} size={24} />
                <span className="min-w-0">
                  <span className="nums block text-base font-bold text-ink">{team.number}</span>
                  <span className="block truncate text-[13.5px] text-muted">{team.name ?? row?.name ?? ''}</span>
                </span>
              </LocaleLink>
              <span className="nums shrink-0 text-[13px] text-dim">
                {row?.rank ? `#${row.rank}` : '--'} · {row ? `${row.wins}-${row.losses}-${row.ties}` : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
