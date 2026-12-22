import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { getRegions } from '@/lib/leaderboard';
import { getRegionCounts } from '@/lib/regionCounts';
import { groupRegions } from '@/lib/regions';
import { ALL_REGIONS, getTickets, isTicketStage, type TicketStage } from '@/lib/tickets';
import { PageHeader } from '@/components/PageHeader';
import { RegionCascade } from '@/components/RegionCascade';
import { TicketsTable } from '@/components/TicketsTable';
import { Tabs } from '@/components/Tabs';
import { CountriesTabs } from '@/components/CountriesTabs';
import type { TabSpec } from '@/lib/tabs';
import { Empty, Panel } from '@/components/ui';
import { Flag } from '@/components/Flag';
import { countryCode } from '@/lib/flags';
import { LocaleLink } from '@/components/LocaleLink';
import { SeasonSelect } from '@/components/shell/SeasonSelect';


// Фильтры в адресе (?tab=, ?region=...): общий кэш страницы их не видит,
// поэтому она собирается на каждый заход. Скорость -- в кэше данных.
export const dynamic = 'force-dynamic';
/** Считается по турнирам сезона, которые обновляет только дневной скан. */
export const revalidate = 300;
export const metadata: Metadata = { title: 'Tickets' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ region?: string; tab?: string }>;
}

/**
 * Кто уже прошёл дальше -- по регионам, местами, а не списком команд.
 *
 * Таблица стран отвечает «насколько глубоко поле страны». Здесь вопрос, с
 * которым в декабре приходят на сайт: кто из нашего региона уже поедет на
 * национальный, и кто -- в Хьюстон. Это два разных этапа и две разные квоты,
 * поэтому они на одной странице, но переключателем, а не вперемешку.
 *
 * Область выбирается, а не берётся вся: место считается проходом по турнирам
 * региона, и «все страны» -- это несколько тысяч турниров за один заход.
 */
export default async function TicketsPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';

  const region = query.region ?? 'All';
  /**
   * Этап читается из `?tab=` -- того же параметра, который ставит `Tabs`.
   *
   * Своё имя `?stage=` выглядело честнее, но переключатель общий, и он пишет
   * `tab`: страница оставалась на первом этапе, что ни нажми.
   */
  const stage: TicketStage = isTicketStage(query.tab) ? query.tab : 'nationals';

  const [regions, regionCounts] = await Promise.all([getRegions(), getRegionCounts(season)]);
  /**
   * Без выбранной страны этап «в Хьюстон» показывает весь мир.
   *
   * Это тот самый вопрос, который задают первым, и страна для него лишняя:
   * чемпионаты идут по всему календарю, у каждого региона своя квота. А на
   * национальный ведут отборы, их тысячи, и общий список там бессмыслен --
   * только там и остаётся просьба выбрать страну.
   */
  const chosen = region !== ALL_REGIONS || stage === 'worlds';
  const tickets = chosen ? await getTickets(season, region, stage) : null;

  const stageTabs: TabSpec[] = [
    { id: 'nationals', label: t.tickets.tabNationals, icon: 'flag' },
    { id: 'worlds', label: t.tickets.tabWorlds, icon: 'trophy' },
  ];

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<SeasonSelect season={season} label={t.nav.season} variant="inline" />}
        title={t.tickets.title}
        subtitle={t.tickets.subtitle}
      />

      <div className="space-y-4">
        <CountriesTabs active="tickets" t={t} />

        <Panel bodyClassName="flex flex-wrap items-center gap-x-3 gap-y-2">
          <RegionCascade
            groups={groupRegions(regions)}
            region={region}
            countryLabel={t.events.country}
            regionLabel={t.events.stateRegion}
            allCountries={t.events.allCountries}
            allRegions={t.events.allStates}
            counts={regionCounts}
            locale={locale}
          />
        </Panel>

        {/* Этап -- вкладкой, потому что это две разные квоты, а не фильтр
            одной таблицы: смешать их значит дать прочитать место на
            национальный как место в Хьюстон. */}
        <Tabs tabs={stageTabs} active={stage} />

        {!chosen || !tickets ? (
          /*
            Пустой экран заменён на сами страны.
            На национальный ведут отборы, и общего списка по миру у этого
            этапа быть не может -- но просьба «выберите страну» над пустой
            панелью не помогает выбрать. Страны те же, что в фильтре,
            крупные сверху, и до своей доезжают в один клик.

            shortcut: США и Канада сюда не попадают -- у них место разыгрывают
            штаты и провинции, и единого кода у страны нет. Выпрямить, когда
            у страницы появится свод по штатам.
          */
          <Panel bodyClassName="space-y-3">
            <p className="text-[12.5px] text-muted">{t.tickets.pickRegion}</p>
            <ul className="flex flex-wrap gap-2">
              {groupRegions(regions)
                // Пустой список подразделений значит, что код группы и есть код региона:
                // у США и Канады он сторожевой, фильтровать по нему нечего.
                .filter((group) => group.subdivisions.length === 0)
                .map((group) => ({ group, teams: regionCounts[group.code] ?? 0 }))
                .sort((a, b) => b.teams - a.teams || a.group.country.localeCompare(b.group.country))
                .slice(0, 16)
                .map(({ group, teams }) => (
                  <li key={group.code}>
                    <LocaleLink
                      href={`/${season}/countries/tickets?region=${group.code}&tab=${stage}`}
                      className="flex items-center gap-1.5 rounded-lg border border-hairline bg-panel2/50 px-2.5 py-1.5 text-[13px] font-semibold text-ink transition hover:border-crimson/45 hover:text-crimsonText"
                    >
                      {countryCode(group.country) && (
                        <Flag code={countryCode(group.country)!} title={group.country} size="sm" />
                      )}
                      {group.country}
                      {teams > 0 && <span className="nums text-[11.5px] font-bold text-dim">{teams}</span>}
                    </LocaleLink>
                  </li>
                ))}
            </ul>
          </Panel>
        ) : (
          <>
            {/*
              Счёт мест -- одной строкой, а не панелью из двух коробок.
              «34 места, 22 заняты» -- это и есть ответ страницы, и на него
              уходил полноэкранный блок, в котором два числа и море пустоты;
              на телефоне он вместе с двумя абзацами пояснений выталкивал
              первую строку таблицы за нижний край.
            */}
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="nums text-2xl font-extrabold tracking-tight text-crimsonText sm:text-[28px]">
                {tickets.secured.toLocaleString(locale)}
                <span className="text-dim">/{tickets.slots.toLocaleString(locale)}</span>
              </span>
              <span className="text-[13px] font-semibold text-dim">{t.tickets.sumSecured}</span>

              {stage === 'worlds' && tickets.houston !== null && (
                <span className="ml-auto text-[12.5px] text-muted">
                  {t.tickets.sumHouston}: <span className="nums font-bold text-ink">{tickets.houston}</span>
                </span>
              )}
            </div>

            {/* Полоса -- то же число глазами: «7 из 312» на слух почти ноль,
                а видно это сразу. */}
            {tickets.slots > 0 && (
              <div className="h-1 overflow-hidden rounded-full bg-panel2" role="presentation">
                <div
                  className="h-full rounded-full bg-crimson transition-all"
                  style={{ width: `${Math.round((tickets.secured / tickets.slots) * 100)}%` }}
                />
              </div>
            )}

            {/*
              Оговорка про догадку ушла в метку на самом турнире (`~` в
              `TicketsTable`), который показан вперемешку с другими в этом же
              списке: одной строкой на всю страницу было нельзя сказать,
              какого из турниров она касается -- Австралия с её настоящими
              шестью местами от FIRST читалась тем же предупреждением, что и
              турнир, для которого отчёта и правда нет.
            */}
            <p className="text-[12.5px] leading-relaxed text-muted">
              {stage === 'worlds' ? t.tickets.scopeWorlds : t.tickets.scopeNationals}
            </p>

            <TicketsTable rows={tickets.rows} season={season} locale={locale} t={t} />
          </>
        )}
      </div>
    </main>
  );
}

