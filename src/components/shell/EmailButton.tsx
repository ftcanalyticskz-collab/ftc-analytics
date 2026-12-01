'use client';

import { useState } from 'react';
import { Modal } from '../Modal';

/**
 * The contact button, which used to be a bare `mailto:`.
 *
 * A `mailto:` link does nothing at all unless the operating system has a mail
 * client registered for it -- which a Windows machine without Outlook does
 * not. The link was correct and the button was dead, with no error and
 * nothing in the console to say why.
 *
 * So the address is shown instead, with a way to copy it and a choice of
 * where to open it. Copying works on every machine, which `mailto:` does not.
 */
export function EmailButton({
  email,
  label,
  className,
  icon,
  labels,
}: {
  email: string;
  label: string;
  className: string;
  icon: string;
  labels: { title: string; note: string; copy: string; copied: string; mailApp: string; gmail: string; close: string };
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // A blocked clipboard is not worth an error: the address is on screen
      // and can be selected by hand.
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title={label}
        className={`flex h-9 w-9 items-center justify-center rounded-xl transition hover:opacity-80 ${className}`}
      >
        <svg viewBox="0 0 24 24" width={17} height={17} aria-hidden fill="currentColor">
          <path d={icon} />
        </svg>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={labels.title}
        size="md"
        closeLabel={labels.close}
      >
        <div className="space-y-3">
          <p className="nums select-all break-all rounded-lg border border-hairline bg-panel2 px-3 py-2.5 text-center text-[15px] font-bold text-ink">
            {email}
          </p>

          <button
            type="button"
            onClick={copy}
            className="w-full rounded-lg bg-crimsonDeep px-3 py-2.5 text-[13px] font-bold uppercase tracking-[0.1em] text-white transition hover:opacity-90"
          >
            {copied ? labels.copied : labels.copy}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`mailto:${email}`}
              className="rounded-lg border border-hairline px-3 py-2 text-center text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {labels.mailApp}
            </a>
            <a
              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`}
              target="_blank"
              rel="noreferrer noopener"
              className="rounded-lg border border-hairline px-3 py-2 text-center text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {labels.gmail}
            </a>
          </div>

          <p className="text-[13px] leading-relaxed text-dim">{labels.note}</p>
        </div>
      </Modal>
    </>
  );
}
