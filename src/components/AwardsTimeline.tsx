'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { useState } from 'react';
import type { TeamAward } from '@/lib/team';
import type { Lang } from '@/lib/i18n';
import { CATEGORY_LABEL, allianceRole, awardMeta, categoryRank, isMajor, placementLabel } from '@/lib/awards';
import { seasonInfo, seasonLabel } from '@/lib/seasons';
import { Panel, cx } from './ui';

/**
 * Awards, grouped the way the Competition Manual groups them.
 *
 * Two distinctions a flat list cannot express drive this layout. A first-place
 * Inspire or a winning alliance is not the same as a third-place Think, so the
 * majors are promoted to banners. And a judged award is ranked 1st-3rd while an
 * alliance award carries a role (captain or partner) instead -- showing "1st"
 * against a winning alliance partner would be simply wrong.
 */
export function AwardsTimeline({
  awards,
  lang,
  currentSeason,
  title,
  emptyLabel,
}: {
  awards: TeamAward[];
  lang: Lang;
  /** Kept expanded by default, so the season in progress needs no clicks. */
  currentSeason: number;
  title: string;
  emptyLabel: string;
}) {
  const seasons = [...new Set(awards.map((award) => award.season))].sort((a, b) => b - a);

  // Everything except the current season starts collapsed.
  const [collapsed, setCollapsed] = useState<Set<number>>(
    () => new Set(seasons.filter((season) => season !== currentSeason)),
  );

  const majors = awards.filter((award) => isMajor(award.name, award.placement));

  function toggle(season: number) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(season)) next.delete(season);
      else next.add(season);
      return next;
    });
  }

  if (awards.length === 0) {
    return (
      <Panel title={title}>
        <p className="py-6 text-center text-sm text-muted">{emptyLabel}</p>
      </Panel>
    );
  }

  return (
    <Panel title={`${title} (${awards.length})`} bodyClassName="space-y-4">
      {majors.length > 0 && (
        <div className="space-y-2">
          {majors.map((award) => {
            const meta = awardMeta(award.name);
            const role = allianceRole(award.name, award.placement);
            return (
              <LocaleLink
                key={`${award.season}-${award.eventCode}-${award.name}-${award.placement}`}
                href={`/${award.season}/events/${award.eventCode}`}
                className="flex items-center gap-3 rounded-xl border border-crimson/50 bg-gradient-to-r from-crimson/[0.14] to-transparent px-4 py-3 transition-all duration-150 hover:translate-x-1 hover:border-crimson"
              >
                <span className="text-2xl" aria-hidden>
                  {meta.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-crimsonText">
                    {role ? role.label[lang] : meta.label}
                  </span>
                  <span className="block truncate text-[13.5px] text-muted">{award.eventName ?? award.eventCode}</span>
                </span>
                {role && (
                  <span className="nums shrink-0 rounded bg-crimson/15 px-1.5 py-0.5 text-[12.5px] font-bold text-crimsonText">
                    {role.code}
                  </span>
                )}
                <span className="nums shrink-0 text-[13px] text-dim">{seasonInfo(award.season).years}</span>
              </LocaleLink>
            );
          })}
        </div>
      )}

      <div className="space-y-2">
        {seasons.map((season) => {
          const rows = awards
            .filter((award) => award.season === season)
            .sort(
              (a, b) =>
                categoryRank(awardMeta(a.name).category) - categoryRank(awardMeta(b.name).category) ||
                a.placement - b.placement,
            );
          const isCollapsed = collapsed.has(season);
          const info = seasonInfo(season);

          return (
            <section key={season} className="overflow-hidden rounded-xl border border-hairline">
              <button
                type="button"
                onClick={() => toggle(season)}
                aria-expanded={!isCollapsed}
                className="flex w-full items-center gap-2 bg-panel2/70 px-3 py-2 text-left transition hover:bg-panel2"
              >
                {/* The season's own artwork, same as the picker and the home
                    page strip, so a year is recognised the same way everywhere. */}
                <img
                  src={info.logo}
                  alt=""
                  width={20}
                  height={20}
                  className="h-5 w-5 shrink-0 object-contain"
                />
                <span className="flex-1 text-[14px] font-semibold text-ink">{seasonLabel(season)}</span>
                <span className="nums text-[13px] text-dim">{rows.length}</span>
                <span
                  className={cx('text-[13px] text-dim transition-transform', !isCollapsed && 'rotate-90')}
                  aria-hidden
                >
                  {'›'}
                </span>
              </button>

              {!isCollapsed && (
                <ul className="divide-y divide-hairline">
                  {rows.map((award) => {
                    const meta = awardMeta(award.name);
                    const placement = placementLabel(award.name, award.placement);
                    const role = allianceRole(award.name, award.placement);
                    const major = isMajor(award.name, award.placement);

                    return (
                      <li key={`${award.eventCode}-${award.name}-${award.placement}`}>
                        <LocaleLink
                          href={`/${award.season}/events/${award.eventCode}`}
                          className="row-link flex items-center gap-3 px-3 py-2.5"
                        >
                          <span className="w-6 shrink-0 text-center text-base" aria-hidden>
                            {meta.icon}
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-baseline gap-x-2">
                              <span className={cx('text-[14px] font-semibold', major ? 'text-crimsonText' : 'text-ink')}>
                                {role ? role.label[lang] : meta.label}
                              </span>
                              {placement && (
                                <span className="nums rounded bg-blush/10 px-1.5 py-0.5 text-[12.5px] font-bold text-blush">
                                  {placement}
                                </span>
                              )}
                              {role && (
                                <span className="nums rounded bg-crimson/10 px-1.5 py-0.5 text-[12.5px] font-bold text-crimsonText">
                                  {role.code}
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[13px] text-muted">
                              {award.eventName ?? award.eventCode}
                              {award.person ? ` · ${award.person}` : ''}
                            </span>
                          </span>

                          <span className="shrink-0 text-[12.5px] uppercase tracking-wider text-dim">
                            {CATEGORY_LABEL[meta.category][lang]}
                          </span>
                        </LocaleLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </Panel>
  );
}
