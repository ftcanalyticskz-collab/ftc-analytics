import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import { config } from '@/lib/config';
import { TeamAvatar } from '../TeamAvatar';
import { CURRENT_SEASON } from '@/lib/seasons';
import { SocialLinks } from './SocialLinks';

/** The team behind the site. */
const TEAM = 32728;

/** Site footer: who made this, and the quiet attributions. */
export function SiteFooter({ t }: { t: Dict }) {
  return (
    <footer className="mt-5 border-t border-hairline px-3 py-4 sm:mt-8 sm:px-5 sm:py-6">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-5 sm:gap-6">
        {/* Who made this, as a card rather than a line of small print.
            A team is a school and a town and a number, and one sentence in
            grey at the bottom of a page says none of that. */}
        <div className="min-w-0">
          <p className="label">{t.footer.createdBy}</p>

          <LocaleLink
            href={`/teams/${TEAM}`}
            aria-label={t.footer.openTeam}
            className="group mt-1.5 flex items-start gap-2.5 rounded-xl border border-hairline bg-panel2/40 p-2.5 sm:mt-2 sm:gap-3 sm:p-3 transition hover:border-crimson/50 hover:bg-panel2 sm:min-w-[20rem]"
          >
            <TeamAvatar teamNumber={TEAM} season={CURRENT_SEASON} size={32} />

            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className="truncate text-[15px] font-extrabold uppercase tracking-[0.04em] text-ink">
                  Celestial
                </span>
                <span className="nums text-[13px] font-bold text-crimsonText">#{TEAM}</span>
              </span>
              <span className="mt-0.5 block truncate text-[13.5px] text-muted">{t.footer.teamSchool}</span>
              <span className="block truncate text-[13px] text-dim">{t.footer.teamPlace}</span>
            </span>

            <span
              aria-hidden
              className="shrink-0 text-[14px] text-dim transition group-hover:text-crimsonText"
            >
              {'↗'}
            </span>
          </LocaleLink>
        </div>

        <div className="flex flex-col items-start gap-3">
          {/* Соцсети переехали сюда из бокового меню: на широком экране меню
              больше не стоит постоянно, а ссылки деться никуда не должны. */}
          <SocialLinks t={t} />

          <nav aria-label={t.nav.primary} className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]">
          <LocaleLink href="/about" className="text-muted transition hover:text-ink">
            {t.nav.about}
          </LocaleLink>
          <LocaleLink href="/methodology" className="text-muted transition hover:text-ink">
            {t.nav.methodology}
          </LocaleLink>
          <LocaleLink href="/api-docs" className="text-muted transition hover:text-ink">
            {t.nav.api}
          </LocaleLink>
          <LocaleLink href="/legal" className="text-muted transition hover:text-ink">
            Legal &amp; Privacy
          </LocaleLink>
          {/* Only where there is somewhere to go: these pointed at bare
              `discord.gg` and `github.com`, which is worse than no link. */}
          {config.links.discord && (
            <LocaleLink
              href={config.links.discord}
              target="_blank"
              rel="noreferrer"
              className="text-muted transition hover:text-ink"
            >
              {t.nav.discord}
            </LocaleLink>
          )}
          {config.links.report && (
            <LocaleLink
              href={config.links.report}
              target="_blank"
              rel="noreferrer"
              className="text-muted transition hover:text-ink"
            >
              {t.nav.reportIssue}
            </LocaleLink>
          )}
          </nav>
        </div>
      </div>

      {/* Откуда данные и чей это сайт.
          Строка была набрана девятью с половиной пикселями и притушена до
          80% -- то есть написана так, чтобы её не читали. Это ровно та
          приписка, которую обязаны прочитать: чьи данные, что FIRST к сайту
          отношения не имеет и что пользоваться этим в коммерческих целях
          нельзя. */}
      <div className="mt-3 space-y-1.5 border-t border-hairline pt-3 text-[12.5px] leading-relaxed text-dim sm:mt-5 sm:pt-4 sm:text-[13px]">
        <p>
          {t.footer.official}{' '}
          <LocaleLink href="https://ftc-events.firstinspires.org/services/API" className="underline decoration-dotted">
            FTC Events
          </LocaleLink>
          . {t.footer.notCommercial}
        </p>
        <p>
          {t.footer.analytics}{' '}
          <LocaleLink href="https://www.firstinspires.org/" className="underline decoration-dotted">
            firstinspires.org
          </LocaleLink>
          .
        </p>
      </div>
    </footer>
  );
}
