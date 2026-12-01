'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Dict } from '@/lib/i18n';
import { WorldsMark } from '../TeamMarks';

/**
 * What this site is, said once on arrival.
 *
 * A dense analytics page is unreadable to somebody who does not already know
 * what OPR is or why a number glows. This is the half-minute that makes the
 * rest legible: what each section holds, what the marks mean, and where the
 * numbers come from.
 *
 * It opens on every visit, because that is what was asked for -- someone who
 * has read it once and wants it gone presses "Do not show again", and the
 * choice is kept in this browser. Escape and the backdrop also close it, but
 * only for this visit.
 */
const KEY = 'ftc_tour_dismissed';

export function WelcomeTour({ t }: { t: Dict }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    /**
     * Decided after mounting, never during render: the answer lives in
     * localStorage, which the server cannot see, so deciding it while
     * rendering gives the two sides different markup and breaks hydration.
     */
    /**
     * `?tour=off` -- для кадра.
     *
     * Страница-ролик показывает настоящий сайт в рамке телефона, и окно
     * «как устроен сайт» вылезало бы прямо поверх него. Снимать его через
     * localStorage нельзя: хранилище у рамки общее со всем сайтом, и выбор
     * посетителя оказался бы сброшен за него.
     */
    try {
      if (new URLSearchParams(window.location.search).get('tour') === 'off') return;
    } catch {
      // Без адресной строки окно просто покажется -- это не поломка.
    }

    try {
      if (window.localStorage.getItem(KEY) === 'yes') return;
    } catch {
      // Private browsing, or storage switched off. Showing it is the safe
      // way to be wrong.
    }
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function never() {
    try {
      window.localStorage.setItem(KEY, 'yes');
    } catch {
      // Then it is shown again next time, which is no great harm.
    }
    setOpen(false);
  }

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.tour.title}
      onClick={() => setOpen(false)}
      // A portal to the body: every panel here has a backdrop-filter, and that
      // makes a containing block for position: fixed, so a dialog rendered in
      // place would be clipped to whatever card it came from.
      className="fixed inset-0 z-[97] flex items-end justify-center bg-void/85 p-0 sm:items-center sm:p-5"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-hairline bg-carbon shadow-2xl sm:max-h-[88vh] sm:rounded-2xl"
      >
        <header className="shrink-0 border-b border-hairline px-4 py-3 sm:px-5 sm:py-4">
          <p className="text-[15px] font-extrabold uppercase tracking-[0.06em] text-ink sm:text-[17px]">
            {t.tour.title}
          </p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted sm:text-[14px]">{t.tour.lead}</p>
        </header>

        <div className="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-auto px-4 py-3 sm:px-5 sm:py-4">
          {t.tour.sections.map((section, index) => (
            <div key={section.title} className="flex gap-3">
              <span
                aria-hidden
                className="nums mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-crimsonDeep text-[12.5px] font-extrabold text-white"
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-ink">{section.title}</p>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-muted">{section.body}</p>
              </div>
            </div>
          ))}

          {/* The marks are the one thing on the site that is pure convention,
              so they are shown rather than described. */}
          <div className="mt-1 rounded-xl border border-hairline bg-panel2/50 p-3">
            <p className="flex items-center gap-2 text-[14px] font-bold text-ink">
              <WorldsMark title={t.nav.qualWorlds} size={13} />
              <span className="nums rank-first">1</span>
              <span className="nums rank-top5">5</span>
              <span className="nums rank-top10">10</span>
              {t.tour.marksTitle}
            </p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{t.tour.marksBody}</p>
          </div>

          <p className="pt-1 text-[13px] leading-relaxed text-dim">{t.tour.honest}</p>
        </div>

        {/* Снизу на телефоне оставлено место под бейдж «Powered by Netlify».
            Хостинг прибивает его к правому нижнему углу окна -- это iframe
            197x64, то есть на экране в 375 точек он занимает больше половины
            ширины и ложился ровно на кнопку «Понятно»: нажать её было нельзя.
            Сдвига влево не хватило бы, поэтому ряд поднят над бейджем. На
            бесплатном тарифе бейдж не выключается; на широком экране он
            никому не мешает, и там отступ обычный. */}
        <footer className="flex shrink-0 items-center gap-2 border-t border-hairline px-4 pt-3 pb-[4.75rem] sm:px-5 sm:py-3">
          <button
            type="button"
            onClick={never}
            className="text-[13px] font-semibold text-dim transition hover:text-crimsonText"
          >
            {t.tour.never}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="ml-auto rounded-lg bg-crimsonDeep px-5 py-2 text-[13px] font-bold uppercase tracking-[0.1em] text-white transition hover:opacity-90"
          >
            {t.tour.close}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
