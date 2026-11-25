import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { PageHeader } from '@/components/PageHeader';
import { MatchCalculator } from '@/components/MatchCalculator';

/**
 * Страница одинакова для всех и ничего не читает из запроса, поэтому её
 * держит кэш: сам таймер работает на клиенте и к серверу не обращается.
 */
export const revalidate = 3600;
export const metadata: Metadata = { title: 'Match timer & score' };

export default async function MatchCalcPage({
  params,
}: {
  params: Promise<{ lang: string; season: string }>;
}) {
  const { lang: routeLang, season: seasonParam } = await params;
  const { t, lang } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader title={t.matchCalc.title} subtitle={t.matchCalc.subtitle} />

      <MatchCalculator
        labels={{
          title: t.matchCalc.timer,
          intro: t.matchCalc.intro,
          start: t.matchCalc.start,
          pause: t.matchCalc.pause,
          resume: t.matchCalc.resume,
          reset: t.matchCalc.reset,
          sound: t.matchCalc.sound,
          youtube: t.matchCalc.youtube,
          phases: {
            idle: t.matchCalc.phaseIdle,
            auto: t.matchCalc.phaseAuto,
            trans: t.matchCalc.phaseTrans,
            tele: t.matchCalc.phaseTele,
            done: t.matchCalc.phaseDone,
          },
          finalSeconds: t.matchCalc.finalSeconds,
          red: t.event.redAlliance,
          blue: t.event.blueAlliance,
          auto: t.event.auto,
          teleop: t.event.teleop,
          penalty: t.matchCalc.penalty,
          penaltyNote: t.matchCalc.penaltyNote,
          total: t.matchCalc.total,
          clear: t.matchCalc.clear,
        }}
      />

      <p className="mt-4 text-[12.5px] leading-relaxed text-dim">{t.matchCalc.source}</p>
    </main>
  );
}
