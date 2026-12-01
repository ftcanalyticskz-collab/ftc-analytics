'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LocaleLink } from './LocaleLink';
import type { TeamVideo, VideoKind } from '@/lib/videos';
import { cx } from './ui';

/**
 * A team's video, inside the profile.
 *
 * It opens as a section of the page rather than a link away, because the point
 * of a profile is to not have to leave it: you are reading a season and a robot
 * reveal is part of that season.
 *
 * The player is a portal to `document.body`. Every panel on this site has a
 * `backdrop-filter`, and that makes a containing block for `position: fixed` --
 * a modal rendered in place would be clipped to the card it came from, which
 * is how every overlay here was broken once.
 *
 * What is listed is a YouTube search, not a record. No FTC data source holds a
 * team's videos, so these are found, not published, and the heading says so.
 */

/** Площадка команды: подпись, адрес и то, что показать мелким шрифтом. */
export interface MediaLink {
  kind: string;
  label: string;
  url: string;
  handle: string | null;
  icon: string;
}

export interface MediaHubLabels {
  links: string;
  title: string;
  note: string;
  close: string;
  all: string;
  reveal: string;
  behindTheBot: string;
  mechanism: string;
  match: string;
  other: string;
  empty: string;
  searchOn: string;
  notConfigured: string;
  watchOn: string;
}

const ORDER: VideoKind[] = ['reveal', 'behindTheBot', 'mechanism', 'match', 'other'];

export function MediaHub({
  videos,
  configured,
  searchUrl,
  searches = [],
  links = [],
  addInstagram,
  labels,
  closeHref,
}: {
  videos: TeamVideo[];
  /** Whether this deployment can search YouTube at all. */
  configured: boolean;
  searchUrl: string;
  /**
   * Готовые поиски -- то, что показывается вместо списка, когда своего
   * поиска на этом развёртывании нет.
   */
  searches?: { label: string; url: string }[];
  /** Площадки команды: Instagram, Threads, YouTube, сайт. */
  links?: MediaLink[];
  /**
   * Плашка «добавить инстаграм»: её ставит профиль, когда аккаунта мы не
   * знаем. Готовым узлом, а не флагом -- почта и подписи живут на странице, и
   * тащить их сюда параметрами незачем.
   */
  addInstagram?: ReactNode;
  labels: MediaHubLabels;
  /** Адрес той же страницы без хаба: им и закрывают. */
  closeHref?: string;
}) {
  const [kind, setKind] = useState<VideoKind | 'all'>('all');
  const [playing, setPlaying] = useState<TeamVideo | null>(null);

  // Only the kinds that actually occur get a filter: a tab that can only ever
  // be empty is a dead end dressed as a choice.
  const kinds = useMemo(() => ORDER.filter((entry) => videos.some((video) => video.kind === entry)), [videos]);
  const shown = kind === 'all' ? videos : videos.filter((video) => video.kind === kind);

  // Escape closes the player, and the page behind it must not scroll under it.
  useEffect(() => {
    if (!playing) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setPlaying(null);
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [playing]);

  return (
    <section className="animate-riseIn rounded-xl border border-hairline bg-panel">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15px] font-bold uppercase tracking-[0.12em] text-ink">
            <PlayMark />
            {labels.title}
          </h2>
          <p className="mt-1 text-[13px] text-dim">{labels.note}</p>
        </div>

        <span className="flex items-center gap-2">
          <a
            href={searchUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="rounded-lg border border-hairline px-2.5 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
          >
            {labels.searchOn}
          </a>

          {closeHref && (
            <LocaleLink
              href={closeHref}
              scroll={false}
              aria-label={labels.close}
              title={labels.close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline text-[15px] leading-none text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              <span aria-hidden>{'\u2715'}</span>
            </LocaleLink>
          )}
        </span>
      </header>

      {/* Блок показывается и ради одной плашки «добавить»: команда без
          единой ссылки -- как раз та, у которой её стоит спросить. */}
      {(links.length > 0 || addInstagram) && (
        <div className="border-b border-hairline px-4 py-2.5">
          <div className="label mb-1.5">{labels.links}</div>
          <div className="flex flex-wrap gap-1.5">
            {links.map((link) => (
              <a
                key={link.kind}
                href={link.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex max-w-full items-center gap-2 rounded-lg border border-hairline bg-panel2 px-2.5 py-1.5 text-[13.5px] text-ink transition hover:border-crimson/50 hover:text-crimsonText"
              >
                <span aria-hidden>{link.icon}</span>
                <span className="font-semibold">{link.label}</span>
                {link.handle && <span className="min-w-0 truncate text-dim">{link.handle}</span>}
              </a>
            ))}
            {addInstagram}
          </div>
        </div>
      )}

      {kinds.length > 1 && (
        <div className="scroll-thin flex gap-1.5 overflow-x-auto border-b border-hairline px-4 py-2.5">
          <Filter active={kind === 'all'} onClick={() => setKind('all')}>
            {labels.all}
          </Filter>
          {kinds.map((entry) => (
            <Filter key={entry} active={kind === entry} onClick={() => setKind(entry)}>
              {labels[entry]}
            </Filter>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-[14px] text-dim">{configured ? labels.empty : labels.notConfigured}</p>

          {/* Готовые запросы: открываются на YouTube уже набранными. */}
          {searches.length > 0 && (
            <ul className="mt-3 flex flex-wrap justify-center gap-1.5">
              {searches.map((search) => (
                <li key={search.label}>
                  <a
                    href={search.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-panel2 px-2.5 py-1.5 text-[13.5px] font-semibold text-ink transition hover:border-crimson/50 hover:text-crimsonText"
                  >
                    <PlayMark />
                    {search.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((video) => (
            <li key={video.id}>
              <button
                type="button"
                onClick={() => setPlaying(video)}
                className="group w-full overflow-hidden rounded-lg border border-hairline bg-panel2 text-left transition hover:border-crimson/50"
              >
                <span className="relative block aspect-video w-full overflow-hidden bg-void">
                  {/* A plain img: these are YouTube's own thumbnail URLs, and
                      routing them through an optimiser would cost a fetch per
                      card for an image that is already the right size. */}
                  <img
                    src={video.thumbnail}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition group-hover:scale-[1.03]"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-void/35 opacity-0 transition group-hover:opacity-100">
                    <PlayMark size={34} />
                  </span>
                  {video.featured && (
                    <span className="absolute left-2 top-2 rounded bg-crimsonDeep px-1.5 py-0.5 text-[11.5px] font-extrabold uppercase tracking-wider text-white">
                      {video.channel}
                    </span>
                  )}
                </span>

                <span className="block p-2.5">
                  <span className="line-clamp-2 block text-[14px] font-semibold leading-snug text-ink">
                    {video.title}
                  </span>
                  <span className="mt-1 block truncate text-[13px] text-dim">
                    {[video.channel, video.publishedAt?.slice(0, 10)].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {playing &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={playing.title}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-void/90 p-3"
            onClick={() => setPlaying(null)}
          >
            <div
              className="w-full max-w-4xl overflow-hidden rounded-xl border border-hairline bg-carbon shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-2.5">
                <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{playing.title}</p>
                <button
                  type="button"
                  onClick={() => setPlaying(null)}
                  aria-label={labels.close}
                  className="shrink-0 rounded px-2 text-[16px] leading-none text-dim transition hover:text-crimsonText"
                >
                  {'×'}
                </button>
              </div>

              <div className="aspect-video w-full bg-void">
                <iframe
                  key={playing.id}
                  src={`https://www.youtube-nocookie.com/embed/${playing.id}?autoplay=1&rel=0`}
                  title={playing.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>

              <div className="flex justify-end border-t border-hairline px-4 py-2">
                <a
                  href={playing.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-[13px] font-semibold text-muted transition hover:text-crimsonText"
                >
                  {labels.watchOn}
                </a>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}

function Filter({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'shrink-0 rounded-lg px-3 py-1.5 text-[13.5px] font-bold transition',
        active ? 'bg-crimsonDeep text-white' : 'bg-panel2 text-crimsonText/70 hover:text-crimsonText',
      )}
    >
      {children}
    </button>
  );
}

function PlayMark({ size = 15 }: { size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className="text-crimsonText">
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  );
}
