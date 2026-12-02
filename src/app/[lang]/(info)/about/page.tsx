import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { SEASONS } from '@/lib/seasons';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/ui';

export const metadata: Metadata = { title: 'About' };

/**
 * Страница одинакова для всех и меняется раз в сезон, поэтому её держит CDN.
 */
export const revalidate = 3600;

interface PageProps {
  params: Promise<{ lang: string }>;
}

export default async function AboutPage({ params }: PageProps) {
  const { lang: routeLang } = await params;
  const { t } = await getShellContext(undefined, isLang(routeLang) ? routeLang : undefined);

  return (
    <main className="max-w-4xl px-3 py-5 sm:px-5">
      <PageHeader title={t.nav.about} subtitle="FTC Analytics" />

      <div className="space-y-4">
        <Panel title={t.nav.about} bodyClassName="space-y-3 text-[14px] leading-relaxed text-muted">
          <p>
            A fact-based information platform for the FIRST Tech Challenge: teams, events, schedules, standings, awards,
            matches and scoring records. Everything shown here is a record published by an official or analytics
            provider, or a direct aggregate of one.
          </p>
          <p>
            Built by FTC team{' '}
            <LocaleLink href="/teams/32728" className="text-crimsonText transition hover:underline">
              32728 Celestial
            </LocaleLink>{' '}
            (Burabay IT Bil, Shuchinsk, Kazakhstan).
          </p>
        </Panel>

        <Panel title="Seasons" bodyClassName="space-y-1.5">
          {/* The season's own artwork, the same image the season picker shows.
              An emoji stood in for it here, which made this read as a list of
              words rather than of the games people remember by their logo. */}
          {SEASONS.map((entry) => (
            <p key={entry.season} className="flex items-center gap-2.5 text-[14px] text-muted">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center">
                <img
                  src={entry.logo}
                  alt=""
                  title={`${entry.game} ${entry.years}`}
                  width={28}
                  height={28}
                  className="max-h-full max-w-full object-contain"
                />
              </span>
              <span className="font-medium text-ink">{entry.game}</span>
              <span className="text-dim">{entry.years}</span>
            </p>
          ))}
        </Panel>

        <div id="documentation" className="scroll-mt-16" />
        <Panel title={t.nav.documentation} bodyClassName="space-y-3 text-[14px] leading-relaxed text-muted">
          <p>
            Official competition data (events, schedules, rankings, awards, standings, playoffs, results) comes from{' '}
            <LocaleLink href="https://ftc-events.firstinspires.org/services/API" className="text-crimsonText underline decoration-dotted">
              FTC Events
            </LocaleLink>
            , the FIRST API. FIRST asks that applications using it link back to that page, and the data may not be used
            for commercial purposes.
          </p>
          <p>
            Historical statistics, performance metrics and records are derived from official FIRST competition
            results,{' '}
            <LocaleLink href="https://www.firstinspires.org/" className="text-crimsonText underline decoration-dotted">
              firstinspires.org
            </LocaleLink>
            .
          </p>
          <p className="text-dim">
            Robot photographs and social accounts beyond a team website are not published by either provider, so this
            platform does not show them rather than inventing them.
          </p>
          <p>
            How every computed figure on this site is calculated, and where it can mislead, is on the{' '}
            <LocaleLink href="/methodology" className="text-crimsonText underline decoration-dotted">
              Methodology
            </LocaleLink>{' '}
            page. What this site stores, and what it does not claim, is set out on the{' '}
            <LocaleLink href="/legal" className="text-crimsonText underline decoration-dotted">
              Legal &amp; Privacy
            </LocaleLink>{' '}
            page.
          </p>
        </Panel>

        {/* Вход в админку.
            Адрес `/admin` ниоткуда не был достижим -- его приходилось
            набирать руками. Ссылка внизу «О проекте» ничего не открывает:
            без пароля там только форма ввода, и прятать её незачем. */}
        <div className="flex justify-end">
          <LocaleLink
            href="/admin"
            prefetch={false}
            className="rounded-lg border border-hairline px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-dim transition hover:border-crimson/50 hover:text-crimsonText"
          >
            {t.admin.title} {'→'}
          </LocaleLink>
        </div>
      </div>
    </main>
  );
}
