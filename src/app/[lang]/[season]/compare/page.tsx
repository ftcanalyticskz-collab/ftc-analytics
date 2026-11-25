import type { Metadata } from 'next';
import { LocaleLink } from '@/components/LocaleLink';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { getTeamPage } from '@/lib/team';
import { seasonLabel } from '@/lib/seasons';
import { PageHeader } from '@/components/PageHeader';
import { AnalyticsTabs } from '@/components/AnalyticsTabs';
import { CompareBoard } from '@/components/CompareBoard';
import { ComparePicker } from '@/components/ComparePicker';
import { Badge, Empty, Panel } from '@/components/ui';

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;

export const metadata: Metadata = {
  title: 'Team comparison',
};

/** Больше четырёх колонок на экране не читается, и это альянс плюс запас. */
const MAX_TEAMS = 4;

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ teams?: string; season?: string }>;
}

/**
 * Сравнение команд.
 *
 * Рейтинг отвечает «кто выше», профиль -- «что у этой команды». Между ними не
 * было страницы, отвечающей «чем эти двое отличаются», хотя именно этот вопрос
 * задают перед выбором альянса.
 *
 * Номера команд живут в адресе, а не в состоянии компонента: сравнение
 * пересылают в чат, и ссылка должна открываться тем же самым.
 */
export default async function ComparePage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);

  const numbers = (query.teams ?? '')
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((value) => Number.isInteger(value) && value > 0 && value < 100000)
    .filter((value, index, all) => all.indexOf(value) === index)
    .slice(0, MAX_TEAMS);

  /**
   * Все команды грузятся разом. Последовательно четыре профиля -- это четыре
   * круга к провайдеру подряд, и страница ждала бы секунды вместо одной.
   */
  const teams = (
    await Promise.all(numbers.map((number) => getTeamPage(number, season).catch(() => null)))
  ).filter((page): page is NonNullable<typeof page> => page !== null);

  return (
    <main className="px-2.5 py-2.5 sm:px-5 sm:py-10">
      <AnalyticsTabs
        active="compare"
        season={season}
        labels={{ predictions: t.nav.predictions, compare: t.nav.compare }}
      />

      <PageHeader
        eyebrow={<Badge tone="scarlet">{seasonLabel(season)}</Badge>}
        title={t.compare.title}
        subtitle={t.compare.intro}
      />

      <div className="space-y-2.5 sm:space-y-4">
        <Panel className="relative z-40" bodyClassName="py-2 sm:py-2.5">
          <ComparePicker
            season={season}
            chosen={teams.map((page) => ({ number: page.profile.number, name: page.profile.name }))}
            max={MAX_TEAMS}
            labels={{
              add: t.compare.add,
              remove: t.compare.remove,
              placeholder: t.compare.placeholder,
              full: t.compare.full.replace('{max}', String(MAX_TEAMS)),
            }}
          />
        </Panel>

        {teams.length === 0 ? (
          <Panel>
            <Empty>{t.compare.empty}</Empty>
          </Panel>
        ) : (
          <CompareBoard teams={teams} season={season} locale={lang === 'ru' ? 'ru-RU' : 'en-US'} t={t} />
        )}

        <p className="px-1 text-[13px] leading-relaxed text-dim">
          {t.compare.note}{' '}
          <LocaleLink href={`/${season}/teams`} className="underline decoration-dotted hover:text-crimson">
            {t.nav.teams}
          </LocaleLink>
          .
        </p>
      </div>
    </main>
  );
}
