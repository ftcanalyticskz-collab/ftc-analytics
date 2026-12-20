'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { useState } from 'react';
import type { TeamAward } from '@/lib/team';
import type { Lang } from '@/lib/i18n';
import { CATEGORY_LABEL, allianceRole, awardMeta, categoryRank, isMajor, placementLabel } from '@/lib/awards';
import { seasonInfo, seasonLabel } from '@/lib/seasons';
import { Modal } from './Modal';
import { Panel, cx } from './ui';

/**
 * Draws one banner straight onto a canvas, at whatever size asked -- a share
 * image needs real pixels, not a screenshot of the clipped, gradient `<div>`
 * the grid shows.
 */
function paintBanner(
  canvas: HTMLCanvasElement,
  { season, label, role, event, tournament }: { season: number; label: string; role: string | null; event: string; tournament: boolean },
) {
  const w = 640;
  const h = 640;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  if (tournament) {
    gradient.addColorStop(0, '#1f5fa8');
    gradient.addColorStop(1, '#17497f');
  } else {
    gradient.addColorStop(0, '#e2701a');
    gradient.addColorStop(1, '#c25510');
  }

  const notch = h * 0.14;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h - notch);
  ctx.lineTo(w / 2, h);
  ctx.lineTo(0, h - notch);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText(String(season), w / 2, 110);

  ctx.font = '900 34px system-ui, sans-serif';
  wrapText(ctx, label.toUpperCase(), w / 2, 190, w - 120, 42);

  if (role) {
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const metrics = ctx.measureText(role);
    const padX = 14;
    const boxW = metrics.width + padX * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(w / 2 - boxW / 2, 270, boxW, 44);
    ctx.fillStyle = '#fff';
    ctx.fillText(role, w / 2, 300);
  }

  ctx.font = '500 26px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  wrapText(ctx, event, w / 2, h - notch - 60, w - 140, 32);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(' ');
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
}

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
  const [enlarged, setEnlarged] = useState<TeamAward | null>(null);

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
      {/* Главные награды -- вымпелами, а не строчками списка.
          Это то, что команда вешает на стену: год, название, турнир. Строкой
          в общем перечне первое место за Inspire читалось наравне с третьим
          местом за Think, хотя это разные вещи. */}
      {majors.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          {majors.map((award) => {
            const meta = awardMeta(award.name);
            const role = allianceRole(award.name, award.placement);
            // Победа на турнире и судейская награда -- разного рода, и цвет
            // здесь единственное, что их различает с одного взгляда.
            const tournament = meta.category === 'tournament';

            return (
              <button
                type="button"
                key={`${award.season}-${award.eventCode}-${award.name}-${award.placement}`}
                title={award.eventName ?? award.eventCode}
                onClick={() => setEnlarged(award)}
                className={cx(
                  'group flex h-[8.5rem] w-[8.5rem] flex-col items-center gap-0.5 px-2 pb-8 pt-2.5 text-center transition-transform duration-150 hover:-translate-y-0.5',
                  tournament
                    ? 'bg-gradient-to-b from-[#1f5fa8] to-[#17497f]'
                    : 'bg-gradient-to-b from-[#e2701a] to-[#c25510]',
                )}
                /* Вырез снизу делает из плитки вымпел; формой, а не картинкой,
                   чтобы он не зависел от темы и масштаба. */
                style={{ clipPath: 'polygon(0 0, 100% 0, 100% 86%, 50% 100%, 0 86%)' }}
              >
                <span className="nums text-[19px] font-black leading-none text-white">{award.season}</span>
                {/* Название награды коротко; роль в альянсе -- кодом рядом.
                    Полное «Winning Alliance -- Alliance Captain» занимало три
                    строки и выдавливало отсюда название турнира. */}
                <span className="text-[11px] font-black uppercase leading-tight tracking-[0.06em] text-white">
                  {meta.label}
                </span>
                {role && (
                  <span className="nums rounded bg-black/25 px-1.5 text-[10px] font-bold leading-[1.35] text-white">
                    {role.code}
                  </span>
                )}
                <span className="line-clamp-2 text-[10.5px] leading-tight text-white/85">
                  {award.eventName ?? award.eventCode}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {enlarged && (
        <BannerModal award={enlarged} lang={lang} onClose={() => setEnlarged(null)} />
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

/** Увеличенный вымпел поверх страницы, со своей скачиваемой картинкой. */
function BannerModal({ award, lang, onClose }: { award: TeamAward; lang: Lang; onClose: () => void }) {
  const meta = awardMeta(award.name);
  const role = allianceRole(award.name, award.placement);
  const tournament = meta.category === 'tournament';
  const event = award.eventName ?? award.eventCode;

  function download() {
    const canvas = document.createElement('canvas');
    paintBanner(canvas, { season: award.season, label: meta.label, role: role?.code ?? null, event, tournament });
    const link = document.createElement('a');
    link.download = `${award.season}-${award.eventCode}-${meta.label.replace(/\s+/g, '-').toLowerCase()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={meta.label}
      subtitle={event}
      size="md"
      action={
        <button
          type="button"
          onClick={download}
          className="shrink-0 rounded-lg border border-hairline bg-panel2 px-3 py-1.5 text-[12.5px] font-bold text-ink transition hover:border-crimson/40 hover:text-crimsonText"
        >
          {'\u2B07\uFE0F'} PNG
        </button>
      }
      bodyClassName="flex items-center justify-center p-8"
    >
      <div
        className={cx(
          'flex h-[18rem] w-[18rem] flex-col items-center gap-1.5 px-6 pb-14 pt-6 text-center',
          tournament ? 'bg-gradient-to-b from-[#1f5fa8] to-[#17497f]' : 'bg-gradient-to-b from-[#e2701a] to-[#c25510]',
        )}
        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 86%, 50% 100%, 0 86%)' }}
      >
        <span className="nums text-[34px] font-black leading-none text-white">{award.season}</span>
        <span className="text-[17px] font-black uppercase leading-tight tracking-[0.06em] text-white">{meta.label}</span>
        {role && (
          <span className="nums rounded bg-black/25 px-2 py-0.5 text-[13px] font-bold leading-[1.35] text-white">
            {role.label[lang]}
          </span>
        )}
        <span className="line-clamp-3 text-[14px] leading-tight text-white/85">{event}</span>
      </div>
    </Modal>
  );
}
