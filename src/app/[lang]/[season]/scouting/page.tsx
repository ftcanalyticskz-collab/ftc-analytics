import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { PageHeader } from '@/components/PageHeader';
import { UploadPanel } from '@/components/UploadPanel';
import { Panel } from '@/components/ui';
import { SeasonSelect } from '@/components/shell/SeasonSelect';


// Фильтры в адресе (?tab=, ?region=...): общий кэш страницы их не видит,
// поэтому она собирается на каждый заход. Скорость -- в кэше данных.
export const dynamic = 'force-dynamic';
/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 15;
export const metadata: Metadata = { title: 'Scouting' };

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ season?: string }>;
}

/**
 * Scouting tools.
 *
 * Deliberately not a ratings engine: the useful, factual tool here is turning a
 * printed or photographed schedule into data and checking it against the
 * official one. Ranking teams against each other is what the event page's
 * standings already do, with real numbers.
 */
export default async function ScoutingPage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { t, season } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);

  return (
    <main className="max-w-5xl px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<SeasonSelect season={season} label={t.nav.season} variant="inline" />}
        title={t.nav.scouting}
        subtitle={t.scouting.subtitle}
      />

      <div className="space-y-4">
        <UploadPanel />

        <Panel title={t.scouting.howTitle} bodyClassName="space-y-2 text-[14px] leading-relaxed text-muted">
          <p>{t.scouting.how1}</p>
          <p>{t.scouting.how2}</p>
        </Panel>
      </div>
    </main>
  );
}
