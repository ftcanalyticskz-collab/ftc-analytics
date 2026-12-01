'use client';

import { useState } from 'react';
import { Modal } from './Modal';

/**
 * «Сообщить о проблеме» на странице команды.
 *
 * Логотип, ссылку на соцсеть и название команда может поправить только сама:
 * мы берём их из открытых источников и не придумываем. Раньше об этом нигде
 * не было сказано, и команда, увидев у себя чужую картинку или пустое место,
 * не знала, к кому идти.
 *
 * Здесь не форма, а два адреса. Форма потребовала бы хранилища, модерации и
 * защиты от спама ради сообщений, которых будет несколько в сезон, -- и
 * главное, подтвердить, что пишет именно эта команда, может только живой
 * человек на той стороне.
 */
export function ReportProblem({
  label,
  title,
  body,
  instagram,
  email,
}: {
  label: string;
  title: string;
  body: string;
  instagram: string;
  email: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-9 rounded-lg border border-hairline px-3 text-[12.5px] font-bold uppercase tracking-[0.08em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
      >
        {label}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={title} size="md">
        <div className="space-y-3 px-1 py-1">
          <p className="text-[13.5px] leading-relaxed text-muted">{body}</p>

          <div className="flex flex-col gap-2">
            {instagram && (
              <a
                href={instagram}
                target="_blank"
                rel="noreferrer noopener"
                className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-panel2/50 px-3 py-2.5 text-[13.5px] transition hover:border-crimson/50"
              >
                <span className="font-semibold text-ink">Instagram</span>
                <span className="truncate text-dim">{instagram.replace(/^https?:\/\/(www\.)?/, '')}</span>
              </a>
            )}

            {email && (
              <a
                href={`mailto:${email}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-panel2/50 px-3 py-2.5 text-[13.5px] transition hover:border-crimson/50"
              >
                <span className="font-semibold text-ink">E-mail</span>
                <span className="truncate text-dim">{email}</span>
              </a>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
