import Link from 'next/link';
import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { seasonInfo, seasonLabel } from '@/lib/seasons';
import { GAME } from '@/lib/biobuzz';
import { gameText } from '@/lib/biobuzz.ru';
import { GAME_RULES, MANUAL_VERSION, RULES, RULE_SECTIONS } from '@/lib/rules';
import { PageHeader } from '@/components/PageHeader';
import { RuleBrowser } from '@/components/RuleBrowser';
import { FieldExplorer, FieldViews } from '@/components/FieldExplorer';
import { Badge, Panel } from '@/components/ui';
import { Collapsible } from '@/components/Collapsible';
import { ManualChat } from '@/components/ManualChat';
import { EmbedButton } from '@/components/EmbedButton';

/**
 * The game guide.
 *
 * Two sources, kept apart on purpose. The game itself -- what scores, what the
 * field holds, how long a match runs -- is transcribed from the Competition
 * Manual and carries the rule numbers it came from. What teams actually did
 * with it is our own match data, and updates by itself as the season runs.
 *
 * Nothing on this page is from memory. A guide that is confidently wrong about
 * a scoring value is worse than no guide: someone builds a strategy on it and
 * finds out at an event.
 */

/**
 * Страница зависит только от адреса, поэтому её можно держать в кэше.
 *
 * Шестьдесят секунд -- осознанный компромисс: за минуту счёт успевает
 * устареть разве что на идущем прямо сейчас матче, а взамен страница
 * перестаёт собираться заново на каждый заход.
 */
export const revalidate = 60;
export const metadata: Metadata = {
  title: 'RoboGame Guide',
  description: 'The BIOBUZZ rules, scoring and field, with every figure taken from the official manual.',
};

interface PageProps {
  params: Promise<{ lang: string; season: string }>;
  searchParams: Promise<{ season?: string }>;
}

/** Read it here, or open it at FIRST. Both are offered; neither is assumed. */
export default async function RoboGameGuidePage({ params, searchParams }: PageProps) {
  const { lang: routeLang, season: seasonParam } = await params;
  const query = await searchParams;
  const { season, lang, t } = await getShellContext(seasonParam, isLang(routeLang) ? routeLang : undefined);
  const info = seasonInfo(season);

  /** The guide's own text, in the reader's language. */
  const text = gameText(lang);

  /** The guide describes BIOBUZZ; an older season shows what it can and says so. */
  const isGameSeason = season === GAME.season;

  return (
    <main className="px-3 py-5 sm:px-5">
      <PageHeader
        eyebrow={<Badge tone="scarlet">{seasonLabel(season)}</Badge>}
        title={
          <span className="inline-flex items-center gap-3">
            <img src={info.logo} alt="" width={36} height={36} className="h-9 w-9 object-contain" />
            <span>
              RoboGame <span className="text-crimson">Guide</span>
            </span>
          </span>
        }
        subtitle={t.guide.intro.replace('{game}', info.game).replace('{years}', info.years)}
        actions={
          <EmbedButton
            label={t.guide.readManual}
            title={t.guide.manualTitle}
            subtitle={t.guide.manualVersion.replace('{version}', MANUAL_VERSION)}
            src={GAME.manualPdfUrl}
            kind="pdf"
            tone="loud"
            sourceLabel={t.guide.download}
            choice={{
              question: t.guide.manualChoice,
              here: t.guide.manualHere,
              away: t.guide.manualAway,
              awayUrl: GAME.manualSeasonUrl,
            }}
          />
        }
      />

      <div className="space-y-4">
        {/* Оглавление.
            На странице девять разделов, и половина из них -- свёрнутые
            заголовки где-то внизу: единственным способом узнать, что здесь
            вообще есть, была прокрутка до конца. Ссылки ведут на якоря, а
            свёрнутый раздел открывается сам, когда на него приходят. */}
        {isGameSeason && (
          <nav aria-label={t.guide.sections} className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {[
              { href: '#game', label: t.guide.theGame },
              { href: '#field', label: t.guide.theField },
              { href: '#assistant', label: t.guide.askManual },
              { href: '#plain', label: t.guide.plainWords },
              { href: '#elements', label: t.guide.fieldExplorer },
              { href: '#timeline', label: t.guide.timeline },
              { href: '#scoring', label: t.guide.scoring },
              { href: '#rp', label: t.guide.rankingPoints },
              { href: '#rules', label: t.guide.ruleDatabase },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-full border border-hairline bg-panel px-3 py-1.5 text-[13px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimson"
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}

        {/* The strip: what game, which revision, how much of it is here. */}
        {/* Three, not four: the fourth was this season's best match score.
            That is a result, and this page is about the rules -- it sent the
            page to fetch the whole season overview for one number that
            answered a question nobody opens a rulebook to ask. */}
        <Panel bodyClassName="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Fact label={t.guide.currentGame} value={info.game} tone="crimson" />
          <Fact label={t.guide.manualRevision} value={MANUAL_VERSION} />
          <Fact label={t.guide.officialRules} value={String(GAME_RULES.length)} />

          {/* The fourth is a way in, not a figure: the rule database is the
              thing people come to this page to search, and it was the last
              section on it. */}
          <a
            href="#rules"
            className="group rounded-lg border border-hairline bg-panel2 px-3 py-2 transition hover:border-crimson/50"
          >
            <p className="label">{t.guide.ruleDatabaseTile}</p>
            <p className="mt-0.5 flex items-baseline gap-1.5 text-lg font-extrabold text-crimson">
              {t.guide.ruleDatabaseSearch}
              <span aria-hidden className="text-[14px] text-dim transition group-hover:text-crimson">
                {'↓'}
              </span>
            </p>
          </a>
        </Panel>

        {isGameSeason ? (
          <>
            {/* The two things people arrive for, side by side and already
                open. Everything heavier is a heading below. */}
            {/* items-start, so a short panel stops where its content stops.
                Stretched to the row height it drew a column-high empty box
                beside the taller one. */}
            <div className="grid items-start gap-4 xl:grid-cols-2">
              <Panel id="game" title={t.guide.theGame} bodyClassName="space-y-3">
                <p className="text-[14px] leading-relaxed text-muted">{text.objective}</p>

                {/* The season kickoff, played here rather than somewhere else.
                    nocookie, and lazy: most people open this page for the field
                    and the rules, and the video should not cost them a request
                    before they ask for it. */}
                <figure className="overflow-hidden rounded-lg border border-hairline bg-void">
                  <div className="aspect-video w-full">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${GAME.kickoffVideoId}?rel=0`}
                      title={`${GAME.name} season kickoff`}
                      loading="lazy"
                      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                </figure>

                <div className="flex flex-wrap gap-2">
                  <EmbedButton
                    label={t.guide.watchKickoff}
                    title={t.guide.kickoffTitle.replace('{game}', GAME.name)}
                    src={GAME.kickoffVideoId}
                    kind="video"
                    tone="loud"
                    sourceLabel="YouTube"
                  />
                  <EmbedButton
                    label={t.guide.readManual}
                    title={t.guide.manualTitle}
                    subtitle={t.guide.manualVersion.replace('{version}', MANUAL_VERSION)}
                    src={GAME.manualPdfUrl}
                    kind="pdf"
                    sourceLabel={t.guide.download}
                    choice={{
              question: t.guide.manualChoice,
              here: t.guide.manualHere,
              away: t.guide.manualAway,
              awayUrl: GAME.manualSeasonUrl,
            }}
                  />
                </div>

              </Panel>

              <Panel id="field" title={t.guide.theField} bodyClassName="space-y-3">
                {/* FIRST's own field tour, and where the field is published.
                    The drawings below come out of the manual; these are the
                    places they come from, so anything here can be checked. */}
                <div className="flex flex-wrap gap-2">
                  <EmbedButton
                    label={t.guide.fieldTour}
                    title={t.guide.fieldTourTitle.replace('{game}', GAME.name)}
                    src={GAME.fieldTourVideoId}
                    kind="video"
                    tone="loud"
                    sourceLabel="YouTube"
                  />
                  <EmbedButton
                    label={t.guide.fieldResources}
                    title={t.guide.fieldResources}
                    subtitle={t.guide.fieldResourcesNote}
                    src={GAME.fieldResourcesUrl}
                    kind="page"
                    sourceLabel={t.guide.manualAway}
                  />
                  {/* The one that cannot be a window: Onshape answers with
                      X-Frame-Options SAMEORIGIN and a frame-ancestors list of
                      its own domains, so an embed of it renders blank. The 3D
                      model below is the version of this that works here, and
                      this link is for anyone who wants the CAD itself. */}
                  <Link
                    href={GAME.fieldCadUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-2 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimson"
                  >
                    {t.guide.fieldCad} {'↗'}
                  </Link>
                </div>

                <FieldViews
                  field={text.fieldImage}
                  model={{
                    // Модель со знаком сезона на бортах: его наносит
                    // scripts/brand-field.mjs, а не интерфейс поверх холста.
                    src: '/biobuzz/field-web-branded.glb',
                    label: `${GAME.name} playing field, 3D`,
                    openLabel: t.guide.model3d,
                    note: t.guide.modelNote,
                    zoomIn: t.guide.zoomIn,
                    zoomOut: t.guide.zoomOut,
                    reset: t.guide.resetView,
                  }}
                  zoomLabel={t.guide.close}
                />
              </Panel>
            </div>

            {/* FIRST's own manual assistant, run by FIRST and answering from
                the manual. It is the thing to reach for first -- a question in
                plain words beats scrolling a hundred and sixty-nine rules --
                so it sits directly under the field, where someone who has just
                looked at the field and has a question still has it in mind. It
                was below the element explorer, which is most of a screen
                further down than anybody scrolls to ask something.

                The rule database stays further down, because the two fail in
                different ways: the assistant needs FIRST's service to be up and
                answers in its own words, while the database is on this page,
                works offline, and hands back the rule number you can show a
                referee. */}
            <Panel
              id="assistant"
              className="mt-4"
              title={t.guide.askManual}
              bodyClassName="space-y-2 p-0"
              action={
                <Link
                  href={GAME.chatbotUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-[13px] font-semibold text-muted transition hover:text-crimson"
                >
                  {t.guide.openNewTab} {'↗'}
                </Link>
              }
            >
              <ManualChat
                src={GAME.chatbotUrl}
                title={t.guide.askManualTitle}
                hint={t.guide.askManualHint}
                about={t.guide.askManualAbout}
                close={t.guide.askManualClose}
              />
            </Panel>

            {/* The same game without the manual's vocabulary, across the page
                in columns. It used to hang off the bottom of the left panel,
                which made that column half again as tall as the one beside it
                and left the gap this row now fills. */}
            <Panel id="plain" title={t.guide.plainWords} className="mt-4">
              {/* A phone gets the questions; the answer opens under the one
                  that is actually being asked. `details` rather than state:
                  it works before the page has hydrated. */}
              <div className="space-y-1.5 sm:hidden">
                {text.plainGame.map((entry) => (
                  <details
                    key={entry.q}
                    className="group rounded-lg border border-hairline bg-panel2/40 open:bg-panel2/60"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 text-[13.5px] font-bold text-ink marker:hidden">
                      {entry.q}
                      <span
                        aria-hidden
                        className="shrink-0 text-[14px] font-normal leading-none text-crimson transition group-open:rotate-45"
                      >
                        +
                      </span>
                    </summary>
                    <p className="border-t border-hairline px-2.5 py-2 text-[13px] leading-relaxed text-muted">
                      {entry.a}
                    </p>
                  </details>
                ))}
              </div>

              <dl className="hidden gap-x-6 gap-y-3 sm:grid sm:grid-cols-2 xl:grid-cols-3">
                {text.plainGame.map((entry) => (
                  <div key={entry.q} className="rounded-lg border border-hairline bg-panel2/40 p-3">
                    <dt className="text-[14px] font-bold text-ink">{entry.q}</dt>
                    <dd className="mt-1 text-[14px] leading-relaxed text-muted">{entry.a}</dd>
                  </div>
                ))}
              </dl>
            </Panel>

            {/* The element list on its own row, across the page. In half a
                column the description and the drawing of an element were a
                narrow ribbon with the picture a screen below the words. */}
            <Panel id="elements" title={t.guide.fieldExplorer} className="mt-4">
              <FieldExplorer
                elements={text.elements}
                labels={{
                  what: t.guide.whatItIs,
                  how: t.guide.howTeamsUse,
                  scores: t.guide.whatItScores,
                  refs: t.guide.manualRefs,
                  pick: t.guide.pickElement,
                  zoom: t.guide.close,
                  openManual: t.guide.openManual,
                  manualSection: t.guide.manualSection,
                  manualSectionNote: t.guide.manualSectionNote,
                }}
              />
            </Panel>


            <Collapsible
              anchor="timeline"
              title={t.guide.timeline}
              hint={t.guide.timelineHint}
              badge="30s / 8s / 2m"
            >
              <div className="space-y-2.5">
                <div className="flex gap-1.5">
                  {text.phases.map((phase) => (
                    <div
                      key={phase.id}
                      style={{ flexGrow: phase.seconds }}
                      className="min-w-0 rounded-lg border border-hairline bg-panel2 px-2.5 py-2"
                    >
                      <p className="nums text-[15px] font-extrabold text-crimson">
                        {phase.seconds >= 60 ? `${phase.seconds / 60}m` : `${phase.seconds}s`}
                      </p>
                      <p className="truncate text-[13px] font-bold text-ink">{phase.label}</p>
                    </div>
                  ))}
                </div>
                <ul className="space-y-1">
                  {text.phases.map((phase) => (
                    <li key={phase.id} className="text-[13.5px] text-muted">
                      <strong className="text-ink">{phase.label}:</strong> {phase.note}
                    </li>
                  ))}
                </ul>
              </div>
            </Collapsible>

            <Collapsible
              anchor="scoring"
              title={t.guide.scoring}
              hint={t.guide.scoringHint}
              badge={`${text.scoring.length} ways`}
            >
              <div className="scroll-thin overflow-auto">
                <table className="w-full text-left text-[14px]">
                  <thead className="bg-panel2 text-dim">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Achievement</th>
                      <th className="px-3 py-2 text-right font-semibold">Auto</th>
                      <th className="px-3 py-2 text-right font-semibold">TeleOp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {text.scoring.map((row) => (
                      <tr key={row.achievement}>
                        <td className="px-3 py-2">
                          <span className="nums mr-2 rounded bg-panel2 px-1.5 py-0.5 text-[12.5px] font-bold uppercase text-dim">
                            {row.group}
                          </span>
                          <span className="text-ink">{row.achievement}</span>
                        </td>
                        <td className="nums px-3 py-2 text-right font-bold text-crimson">{row.auto ?? '--'}</td>
                        <td className="nums px-3 py-2 text-right font-bold text-crimson">{row.teleop ?? '--'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-[13px] text-dim">
                  Table 10-2. Championship thresholds are published as TBA in this revision.
                </p>
              </div>
            </Collapsible>

            <Collapsible
              anchor="rp"
              title={t.guide.rankingPoints}
              hint={t.guide.rankingHint}
              badge={`${text.rankingPoints.length}`}
            >
              <div className="space-y-2">
                {text.rankingPoints.map((entry) => (
                  <p key={entry.label} className="flex gap-2.5 text-[14px] text-muted">
                    <span className="nums shrink-0 rounded bg-crimsonDeep px-1.5 py-0.5 text-[13px] font-extrabold text-white">
                      +{entry.rp}
                    </span>
                    <span>
                      <strong className="text-ink">{entry.label}</strong> {'\u2014'} {entry.earned}
                    </span>
                  </p>
                ))}
              </div>
            </Collapsible>
          </>
        ) : (
          <Panel title={t.guide.theGame} bodyClassName="space-y-2">
            <p className="text-[14px] leading-relaxed text-muted">
              {t.guide.otherSeason
                .replace('{game}', GAME.name)
                .replace('{years}', GAME.years)
                .replace('{other}', info.game)}
            </p>
            <Link href="?season=2026" className="inline-block text-[14px] font-semibold text-crimson hover:underline">
              {t.guide.switchSeason.replace('{years}', GAME.years)} {'→'}
            </Link>
          </Panel>
        )}

        <Collapsible
          anchor="rules"
          title={t.guide.ruleDatabase}
          hint={t.guide.ruleDatabaseHint}
          badge={`${GAME_RULES.length} ${t.guide.ruleFound}`}
        >
          <div className="space-y-3">
          <p className="text-[13.5px] leading-relaxed text-muted">
            {t.guide.ruleIntro}{' '}
            <Link
              href={GAME.manualUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="font-semibold text-crimson underline decoration-dotted"
            >
              {t.guide.ruleIntroLink}
            </Link>{' '}
            {t.guide.ruleIntroTail}
          </p>

          <RuleBrowser
            rules={RULES}
            sections={RULE_SECTIONS}
            labels={{
              placeholder: t.guide.rulePlaceholder,
              all: t.guide.ruleAll,
              gameScope: t.guide.ruleGameScope,
              found: t.guide.ruleFound,
              empty: t.guide.ruleEmpty,
              hint: t.guide.ruleHint,
            }}
            />
          </div>
        </Collapsible>
      </div>
    </main>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: 'crimson' }) {
  return (
    <div className="rounded-lg border border-hairline bg-panel2 px-3 py-2">
      <p className="label">{label}</p>
      <p className={`nums mt-0.5 text-lg font-extrabold ${tone === 'crimson' ? 'text-crimson' : 'text-ink'}`}>
        {value}
      </p>
    </div>
  );
}
