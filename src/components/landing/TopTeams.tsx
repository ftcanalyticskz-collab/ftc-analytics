import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import type { TeamRecordRow } from '@/lib/leaderboard';
import { TeamAvatar } from '../TeamAvatar';
import { Flag } from '../Flag';
import { countryCode } from '@/lib/flags';
import { Panel, fmt } from '../ui';

/**
 * Кто сейчас первый в мире.
 *
 * Главная рассказывала, что происходит -- турниры, результаты, рекорды -- но
 * ни слова о том, кто лучший, хотя рейтинг и есть главная таблица сайта.
 * Пять строк: место, команда, страна и та самая цифра, по которой считается
 * место.
 *
 * Данные те же, что на странице рейтинга, и берутся тем же вызовом: это не
 * второй источник правды, а первые пять строк одного списка.
 */
export function TopTeams({
  rows,
  season,
  t,
}: {
  rows: TeamRecordRow[];
  season: number;
  t: Dict;
}) {
  if (rows.length === 0) return null;

  return (
    <Panel
      title={t.landing.topTeams}
      bodyClassName="p-0"
      action={
        <LocaleLink
          href={`/${season}/rating?tab=team`}
          className="text-[13px] text-muted transition hover:text-crimsonText"
        >
          {t.home.seeAll} {'→'}
        </LocaleLink>
      }
    >
      <ul>
        {rows.map((row) => (
          <li key={row.teamNumber} className="border-b border-hairline last:border-0">
            <LocaleLink
              href={`/${season}/teams/${row.teamNumber}`}
              className="row-link flex items-center gap-2 px-2.5 py-1.5 sm:gap-3 sm:px-3 sm:py-2"
            >
              <span className="nums w-5 shrink-0 text-[13px] font-bold text-dim sm:w-6 sm:text-[13.5px]">
                {row.place}
              </span>

              <TeamAvatar teamNumber={row.teamNumber} season={season} size={20} />

              {countryCode(row.country) && (
                <Flag code={countryCode(row.country)!} title={row.country ?? ''} size="sm" />
              )}

              <span className="nums shrink-0 text-[13px] font-bold text-crimsonText sm:text-[14px]">
                {row.teamNumber}
              </span>

              <span className="min-w-0 flex-1 truncate text-[13px] text-ink sm:text-[14px]">
                {row.name}
              </span>

              {/* Число без названия -- просто число. Подпись стоит рядом,
                  а не только в заголовке колонки, которого в этом списке нет. */}
              <span className="flex shrink-0 items-baseline gap-1.5">
                <span className="nums text-[13px] font-bold text-ink sm:text-[14px]">
                  {fmt(row.npOpr, 1)}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-dim">
                  npOPR
                </span>
              </span>
            </LocaleLink>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
