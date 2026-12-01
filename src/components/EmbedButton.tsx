'use client';

import { useState } from 'react';
import { Modal } from './Modal';
import { cx } from './ui';

/**
 * A button that opens something in a window instead of leaving the page.
 *
 * The guide used to send people to YouTube, to FIRST's resource library and to
 * the manual PDF in new tabs. Every one of those is a page they then have to
 * find their way back from, for something they only wanted to glance at. All
 * three are served without `X-Frame-Options` or a `frame-ancestors` rule, so
 * they can simply be shown here.
 *
 * The window still carries a link to the source, because an embedded PDF is a
 * poor place to read a hundred and seventy pages, and because anything shown
 * in a frame should say where it came from.
 */
export function EmbedButton({
  label,
  title,
  subtitle,
  src,
  kind,
  tone = 'quiet',
  sourceLabel,
  closeLabel = 'Close',
  choice,
}: {
  label: string;
  title: string;
  subtitle?: string;
  /** For a video this is the YouTube id; otherwise the page or file URL. */
  src: string;
  kind: 'video' | 'page' | 'pdf';
  tone?: 'loud' | 'quiet';
  sourceLabel: string;
  closeLabel?: string;
  /**
   * Ask first, where both answers are reasonable.
   *
   * The manual is a hundred and seventy pages. Reading it in a frame is right
   * for looking one rule up and wrong for working through a section, and only
   * the person reading knows which they are doing -- so they are asked instead
   * of being sent one way.
   */
  choice?: { question: string; here: string; away: string; awayUrl: string };
}) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);

  const url =
    kind === 'video' ? `https://www.youtube-nocookie.com/embed/${src}?rel=0&autoplay=1` : src;
  const source = kind === 'video' ? `https://www.youtube.com/watch?v=${src}` : src;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAsking(Boolean(choice));
          setOpen(true);
        }}
        className={cx(
          'flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-bold uppercase tracking-[0.1em] transition',
          tone === 'loud'
            ? 'bg-crimsonDeep text-white hover:opacity-90'
            : 'border border-hairline text-muted hover:border-crimson/50 hover:text-crimsonText',
        )}
      >
        {kind === 'video' ? '▶' : kind === 'pdf' ? '☰' : '⧉'} {label}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        subtitle={subtitle}
        size="full"
        bodyClassName="p-0"
        closeLabel={closeLabel}
        action={
          <a
            href={source}
            target="_blank"
            rel="noreferrer noopener"
            className="shrink-0 text-[13px] font-semibold text-muted transition hover:text-crimsonText"
          >
            {sourceLabel} {'↗'}
          </a>
        }
      >
        {asking && choice ? (
          <div className="grid h-full place-items-center p-6">
            <div className="w-full max-w-md space-y-3 text-center">
              <p className="text-[14px] leading-relaxed text-muted">{choice.question}</p>

              <button
                type="button"
                onClick={() => setAsking(false)}
                className="w-full rounded-lg bg-crimsonDeep px-3 py-3 text-[13px] font-bold uppercase tracking-[0.1em] text-white transition hover:opacity-90"
              >
                {choice.here}
              </button>

              <a
                href={choice.awayUrl}
                target="_blank"
                rel="noreferrer noopener"
                onClick={() => setOpen(false)}
                className="block w-full rounded-lg border border-hairline px-3 py-3 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
              >
                {choice.away} {'↗'}
              </a>
            </div>
          </div>
        ) : (
        <iframe
          src={url}
          title={title}
          // The window is only built once it is opened, so there is nothing to
          // defer: lazy here would wait for a scroll that never comes.
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full border-0 bg-white"
        />
        )}
      </Modal>
    </>
  );
}
