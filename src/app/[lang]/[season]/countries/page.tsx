import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { seasonLabel } from '@/lib/seasons';
import { getCountryRanking, isCountrySort, sortCountries } from '@/lib/countryRank';
import { PageHeader } from '@/components/PageHeader';
import { CountryTable } from '@/components/CountryTable';
import { CountriesTabs } from '@/components/CountriesTabs';
import { Badge, fmt } from '@/components/ui';

/** Считается из сезонного хранилища, которое обновляет только дневной скан. */
export const revalidate = 300;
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
        <CountriesTabs active="table" t={t} />

        {/*
          Три числа -- строкой, а не тремя коробками с иконками.
          Это подписи к таблице, а не сама таблица: на телефоне панель из
          трёх плиток занимала треть экрана и отодвигала первую страну за
          нижний край, ради чисел, которые читаются за секунду.
        */}
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] text-muted">
          <span className="nums text-xl font-extrabold tracking-tight text-crimsonText">
            {rows.length.toLocaleString(locale)}
          </span>
          <span className="font-semibold">{t.countries.sumCountries}</span>
          <span className="text-dim">&middot;</span>
          <span className="nums font-bold text-ink">{ranking.rankedWorld.toLocaleString(locale)}</span>
          <span>{t.countries.sumRanked}</span>
          <span className="text-dim">&middot;</span>
          <span>{t.countries.sumCutoff}</span>
          <span className="nums font-bold text-ink">{fmt(ranking.eliteCutoff, 1)}</span>
        </p>

        <CountryTable rows={rows} sort={sort} desc={desc} season={season} locale={locale} t={t} />
      </div>
    </main>
  );
}
