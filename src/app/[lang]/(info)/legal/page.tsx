import { LocaleLink } from '@/components/LocaleLink';
import type { Metadata } from 'next';
import { config } from '@/lib/config';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/ui';

/**
 * Страница одинакова для всех и меняется раз в сезон, поэтому её держит CDN.
 */
export const revalidate = 3600;

/**
 * Legal and privacy.
 *
 * Written from what this codebase actually does, not from a template. Every
 * claim below is checkable against a file: the cookie names are the ones in
 * `prefs.ts` and `watchlist.ts`, the browser-only history is `recentSearch.ts`,
 * and "no analytics" means there is no tracking script in `layout.tsx` -- which
 * is the kind of sentence that stops being true quietly, so it is worth
 * re-reading whenever something is added to the shell.
 *
 * English only, like the About page: a translated legal text that drifts out of
 * step with the original is worse than one language that is right.
 */

export const metadata: Metadata = {
  title: 'Legal & Privacy',
  description: 'What FTC Analytics collects, where its data comes from, and what it does not claim.',
};

/** The date this text was last revised by hand. Not a build timestamp. */
const UPDATED = 'November 4, 2026';

export default function LegalPage() {
  return (
    <main className="max-w-3xl px-3 py-5 sm:px-5">
      <PageHeader title="Legal & Privacy" subtitle={`Last updated ${UPDATED}`} />

      <div className="space-y-4">
        <Section title="Not affiliated with FIRST">
          <p>
            FTC Analytics is an independent, non-commercial project built by an FTC team. It is not produced,
            endorsed, sponsored by, or affiliated with <em>FIRST</em>®, and “FIRST Tech Challenge”, “FTC” and related
            marks belong to their respective owners. Public team, event and match data is sourced through the{' '}
            <Ext href="https://ftc-events.firstinspires.org/services/API">FIRST Tech Challenge Events API</Ext>.
          </p>
        </Section>

        <Section title="Data accuracy">
          <p>
            Team, event and match records come from FIRST’s own public API. The statistics derived from that data —
            OPR, npOPR, rankings, win probabilities, projected scores and similar calculated metrics — are computed
            independently and are <strong className="text-ink">not provided or verified by FIRST</strong>. They are
            estimates meant for general interest and scouting, not official results.
          </p>
          <p>
            Figures are cached briefly and refreshed as events run, so they can lag, be incomplete, or be wrong. Match
            predictions are a model, and a model is an opinion with arithmetic in it. Check official FIRST sources
            before relying on any number here for a competition decision.
          </p>
        </Section>

        <Section title="No warranty, use at your own risk">
          <p>
            This site is provided “as is”, without warranty of any kind, express or implied, including accuracy,
            availability, or fitness for a particular purpose. Its authors are not liable for any loss, damage or
            consequence arising from your use of, or reliance on, the site or the data it presents.
          </p>
        </Section>

        <Section title="What is stored">
          <p>There are no accounts here, and nothing below identifies you.</p>
          <ul className="space-y-2.5">
            <Item label="No analytics, no tracking">
              There is no Google Analytics, no advertising or third-party tracking script, and no sign-up. Nothing on
              this site builds a profile of you.
            </Item>
            <Item label="Preference cookies">
              Three small first-party cookies remember how you left the site: <Code>ftc_season</Code>,{' '}
              <Code>ftc_theme</Code> and <Code>ftc_lang</Code> — the season, the light or dark theme, and the language.
              They hold those values and nothing else.
            </Item>
            <Item label="Favorites">
              The teams you follow are kept in a <Code>ftc_watchlist</Code> cookie, as a plain list of team numbers, and
              mirrored to the site’s database so the list survives a cleared browser. It is a list of teams, not of
              people: nothing in it says who you are.
            </Item>
            <Item label="Recent searches">
              Stored only in your own browser, under <Code>ftc_recent_searches</Code> in local storage, so your own
              history appears on your own device. It never leaves the browser and never reaches the server, and the
              Clear button really does delete it.
            </Item>
            <Item label="Uploaded schedules">
              If you use the scouting upload to read a printed or photographed match schedule, the file’s name, type,
              size and the text read out of it are stored so the result can be shown and checked. Do not upload a
              document that contains anything you would not publish.
            </Item>
            <Item label="Logo submissions">
              A logo submitted for a team profile is stored with the team number, file name, type and size, and is
              reviewed before it replaces anything shown publicly. Only submit a logo your team owns or has the right
              to use; a submission that infringes someone else’s rights will be removed.
            </Item>
            <Item label="Server logs">
              Like any site, the hosting platform records standard technical request data — IP address, browser type,
              timestamp — for security and abuse prevention. It is not used to build profiles, is not sold or shared,
              and is not tied to any account, because there are none.
            </Item>
          </ul>
        </Section>

        <Section title="Third-party links">
          <p>
            This site links out to FIRST’s own sites and to team social accounts. Those are run by other people, have
            their own privacy practices, and nothing here controls them.
          </p>
        </Section>

        <Section title="Reporting a problem">
          <p>
            To report an error, or to ask that something about your team be corrected or removed, write to{' '}
            {config.links.email ? (
              <Ext href={`mailto:${config.links.email}`}>{config.links.email}</Ext>
            ) : (
              <span>the contact address in the footer</span>
            )}
            {config.links.instagram && (
              <>
                {' '}
                or message <Ext href={config.links.instagram}>our Instagram</Ext> from your official team account
              </>
            )}
            . Corrections to competition data itself belong with FIRST, since this site only reports what their API
            returns.
          </p>
        </Section>

        <Section title="Changes to this page">
          <p>
            This page is revised as the site changes; the date above is the last revision. It describes how the site
            works today, and it is written by the people who build it rather than by a lawyer — for a specific legal
            question about your own use of the site, ask someone qualified.
          </p>
        </Section>

        <p className="px-1 text-[13px] leading-relaxed text-dim">
          Official competition data from FTC Events. This data may not be used for commercial purposes. See also the{' '}
          <LocaleLink href="/about" className="underline decoration-dotted transition hover:text-ink">
            About page
          </LocaleLink>{' '}
          for where each figure comes from.
        </p>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Panel title={title} bodyClassName="space-y-3 text-[14px] leading-relaxed text-muted">
      {children}
    </Panel>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span aria-hidden className="mt-[0.45rem] h-1 w-1 shrink-0 rounded-full bg-crimson/70" />
      <span>
        <strong className="font-semibold text-ink">{label}.</strong> {children}
      </span>
    </li>
  );
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  const external = href.startsWith('http');
  return (
    <LocaleLink
      href={href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noreferrer noopener' : undefined}
      className="text-crimsonText underline decoration-dotted transition hover:text-scarlet"
    >
      {children}
    </LocaleLink>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-panel2 px-1 py-0.5 font-mono text-[13px] text-ink">{children}</code>
  );
}
