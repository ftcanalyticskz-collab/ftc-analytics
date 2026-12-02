import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { seasonLabel } from '@/lib/seasons';
import { getCountryRanking, isCountrySort, sortCountries } from '@/lib/countryRank';
import { PageHeader } from '@/components/PageHeader';
import { CountryTable } from '@/components/CountryTable';
import { Badge, Panel, fmt } from '@/components/ui';
import { NavIcon, type NavIconName } from '@/components/shell/NavIcon';

/** Считается из сезонного хранилища, поэтому держится в кэше как рейтинг. */
export const revalidate = 15;
export const metadata: Metadata = { title: 'Countries' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ sort?: string; dir?: string }>;
}

export default async function CountriesPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const sort = isCountrySort(query.sort) ? query.sort : 'ranked';
  const desc = query.dir !== 'asc';

  const ranking = await getCountryRanking(season);
  const rows = sortCountries(ranking.rows, sort, desc);

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<Badge>{seasonLabel(season)}</Badge>}
        title={t.countries.title}
        subtitle={t.countries.subtitle}
      />

      <div className="space-y-4">
        {/* Три числа, к которым относится вся таблица: сколько стран, из
            скольких команд они набраны и где проходит черта верхнего
            процента. Без последнего колонка «Top 1%» -- число без единицы. */}
        <Panel bodyClassName="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-3">
          <Stat icon="globe" label={t.countries.sumCountries} value={rows.length.toLocaleString(locale)} tone="crimson" />
          <Stat icon="users" label={t.countries.sumRanked} value={ranking.rankedWorld.toLocaleString(locale)} />
          <div className="col-span-2 sm:col-span-1">
            <Stat icon="trophy" label={t.countries.sumCutoff} value={fmt(ranking.eliteCutoff, 1)} />
          </div>
        </Panel>

        <CountryTable rows={rows} sort={sort} desc={desc} season={season} locale={locale} t={t} />
      </div>
    </main>
  );
}

/** Одно число над таблицей. */
function Stat({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone?: 'crimson';
  icon?: NavIconName;
}) {
  return (
    <div className="panel flex h-full items-center gap-2.5 px-2 py-1.5 sm:px-3 sm:py-2">
      {icon && (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-panel2 text-muted sm:size-9">
          <NavIcon name={icon} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="label leading-tight">{label}</div>
        <div
          className={`nums mt-0.5 text-[15px] font-bold tracking-tight sm:text-xl ${tone === 'crimson' ? 'text-crimsonText' : 'text-ink'}`}
        >
          {value}
        </div>
      </div>
    </div>
  );
}
