'use client';

import { useState } from 'react';
import { Modal } from './Modal';

/**
 * Кнопка на месте недостающего инстаграма команды.
 *
 * Инстаграм есть почти у каждой команды, а в наших данных -- у каждой
 * шестой: официальный реестр FIRST хранит одно поле `website`, и большинство
 * команд его не заполняет. Остальное собрано обходом сайтов самих команд.
 *
 * Поэтому пустое место здесь -- не «инстаграма нет», а «мы его не знаем», и
 * сказать это должен сам профиль. Тот, кто пришёл на страницу своей команды и
 * видит, что её аккаунта нет, -- единственный человек, который знает ответ
 * наверняка и которому не нужно ничего проверять.
 *
 * Почта, а не форма: форма означает хранилище, очередь и модерацию, а ссылка
 * на чужой аккаунт в профиле живой команды обязана проходить через человека.
 * Пока таких писем единицы в неделю, почтовый ящик и есть очередь.
 */
export function AddInstagram({
  email,
  teamNumber,
  teamName,
  labels,
}: {
  email: string;
  teamNumber: number;
  teamName: string;
  labels: {
    /** Надпись на плашке. */
    add: string;
    title: string;
    note: string;
    copy: string;
    copied: string;
    mailApp: string;
    gmail: string;
    close: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Тема и текст готовыми: человек, который пришёл сюда с телефона, должен
  // дописать один хэндл, а не сочинять письмо.
  const subject = `Instagram for FTC team ${teamNumber}`;
  const body = `Team ${teamNumber} ${teamName}\nInstagram: @`;

  const mailto = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const gmail =
    `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}` +
    `&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Заблокированный буфер -- не ошибка: адрес на экране, его видно.
    }
  }

  return (
    <>
      {/* Пунктир, а не сплошная рамка: это пустое место, которое можно
          заполнить, а не ещё одна ссылка в ряду настоящих. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex max-w-full items-center gap-2 rounded-lg border border-dashed border-hairline px-2.5 py-1.5 text-[13.5px] text-dim transition hover:border-crimson/50 hover:text-crimsonText"
      >
        <span aria-hidden>{'➕'}</span>
        <span className="font-semibold">{labels.add}</span>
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
              href={mailto}
              className="rounded-lg border border-hairline px-3 py-2 text-center text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {labels.mailApp}
            </a>
            <a
              href={gmail}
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
