'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { seasonInfo } from '@/lib/seasons';
import { SeasonRecapCard, type RecapLabels } from './SeasonRecapCard';
import { cx } from './ui';

/**
 * The row that sits under the profile header: which season you are looking at,
 * and the two things you can open.
 *
 * The analytics stay closed. A profile is read far more often than it is
 * studied, and a page that opens with five charts makes the things most people
 * came for -- where the team stands, what it last played -- harder to find. The
 * dashboard is one click away and remembers nothing: closing it puts the page
 * back exactly as it was.
 *
 * The season pills are links rather than buttons, so each season is an address
 * that can be shared and opened directly, and the whole profile is rebuilt for
 * it on the server.
 */
export function ProfileControls({
  seasons,
  season,
  teamNumber,
  yoyOpen,
  yoyClose,
  recapOpen,
  evolution,
  recapLabels,
  locale,
  summary,
}: {
  /** Seasons the team actually competed in, newest first. */
  seasons: number[];
  season: number;
  teamNumber: number;
  yoyOpen: string;
  yoyClose: string;
  recapOpen: string;
  /** The dashboard, rendered by the server and revealed here. */
  evolution: ReactNode;
  /** Wording for the recap, which loads its own data when opened. */
  recapLabels: RecapLabels;
  locale: string;
  /** Счёт сезона одной строкой -- он встаёт рядом с кнопками. */
  summary?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [showRecap, setShowRecap] = useState(false);

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Horizontal scroll rather than wrapping: a team with eight seasons
            would otherwise push the whole page down on a phone. */}
        <div className="scroll-thin -mx-1 order-2 flex w-full min-w-0 gap-2.5 overflow-x-auto px-1 pb-1 sm:order-1 sm:w-auto">
          {seasons.map((entry) => {
            const info = seasonInfo(entry);

            return (
              <LocaleLink
                key={entry}
                href={`/${entry}/teams/${teamNumber}`}
                aria-current={entry === season ? 'page' : undefined}
                title={`${info.game} · ${entry}`}
                className={cx(
                  'flex h-14 w-14 shrink-0 items-center justify-center rounded-full border transition',
                  entry === season
                    ? 'border-crimson bg-crimson'
                    : 'border-hairline bg-panel hover:border-crimson/50',
                )}
              >
                {/* Один знак сезона в круге, без года рядом.
                    Год дублировал то, что и так нарисовано на знаке, и
                    растягивал каждую пилюлю вдвое: у команды с восемью
                    сезонами ряд уезжал за край экрана. Год остаётся в
                    подсказке и в подписи для скринридера. */}
                <img
                  src={info.logo}
                  alt={String(entry)}
                  width={34}
                  height={34}
                  className="h-[34px] w-[34px] object-contain"
                />
              </LocaleLink>
            );
          })}
        </div>

        {/* Счёт сезона и обе кнопки -- одной строкой.
            Сводка стояла отдельной карточкой ниже вкладок, а кнопки занимали
            свою строку над ними: три полосы на то, что читается одной. */}
        {summary && <div className="order-3 w-full min-w-0 sm:order-2 sm:w-auto sm:flex-1">{summary}</div>}

        {/* На телефоне кнопки идут первыми -- так в прототипе: сначала чем
            посмотреть сезон, потом какой сезон, потом его счёт. На широком
            экране все трое стоят одной строкой. */}
        <div className="order-1 flex w-full shrink-0 gap-2 sm:order-3 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={() => setOpen((state) => !state)}
            aria-expanded={open}
            // Ширина по надписи, а не 8.5rem на обе: «Season analysis» в них
            // не помещалась и ломалась на две строки рядом с однострочной YOY.
            className="h-8 flex-1 whitespace-nowrap rounded-lg border border-hairline bg-panel px-3 text-[11.5px] sm:flex-none font-bold uppercase tracking-[0.08em] text-ink transition hover:border-crimson/50 hover:text-crimsonText sm:h-10 sm:px-5 sm:text-[13.5px] sm:tracking-[0.1em]"
          >
            {open ? yoyClose : yoyOpen}
          </button>
          <button
            type="button"
            onClick={() => setShowRecap(true)}
            className="h-8 flex-1 whitespace-nowrap rounded-lg border border-crimson/50 bg-crimson/10 px-3 text-[11.5px] sm:flex-none font-bold uppercase tracking-[0.08em] text-crimsonText transition hover:bg-crimson/20 sm:h-10 sm:px-5 sm:text-[13.5px] sm:tracking-[0.1em]"
          >
            {recapOpen}
          </button>
        </div>
      </div>

      {/* The accordion animates on a grid row rather than a fixed height, so it
          does not need to know how tall the dashboard is. */}
      <div
        className={cx(
          'grid transition-all duration-300 ease-out',
          open ? 'mt-4 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">{open && evolution}</div>
      </div>

      {showRecap && (
        <RecapOverlay onClose={() => setShowRecap(false)}>
          <SeasonRecapCard
            teamNumber={teamNumber}
            season={season}
            seasons={seasons}
            labels={recapLabels}
            locale={locale}
            onClose={() => setShowRecap(false)}
          />
        </RecapOverlay>
      )}
    </div>
  );
}

/** The recap sits over the page: nothing below it moves while it is open. */
function RecapOverlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  // Portalled to the body: panels on this site use `backdrop-blur`, which
  // becomes the containing block for `position: fixed` inside them.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-auto bg-void/80 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="recap-in my-auto w-full max-w-2xl">{children}</div>
    </div>,
    document.body,
  );
}
