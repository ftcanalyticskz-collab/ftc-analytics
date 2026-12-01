'use client';

import { useState } from 'react';
import { cx } from './ui';

/**
 * FIRST's manual assistant, loaded only when it is asked for.
 *
 * Раньше свёрнутый вид был самим ассистентом, обрезанным до полутора
 * сантиметров: чужая страница высотой в 36rem в окне высотой в 9.5rem. Видно
 * из неё было то, что случайно оказалось на этой высоте, -- середину
 * дисклеймера, обрубленную сверху и снизу, с нашей кнопкой поверх текста. На
 * телефоне обрезалось по-другому, но так же бессмысленно: чужую вёрстку
 * нельзя подрезать по своему окну и ждать, что получится опрятно.
 *
 * Поэтому свёрнутый вид -- наш собственный: что это такое, чего от него
 * ждать и кнопка. Сам кадр появляется только после нажатия. Побочная польза:
 * пока ассистента не позвали, страница не ходит на чужой сервер.
 */
export function ManualChat({
  src,
  title,
  hint,
  about,
  close,
}: {
  src: string;
  title: string;
  /** Подпись на кнопке. */
  hint: string;
  /** Чем это является и чем не является -- до того, как открыть. */
  about: string;
  close: string;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <div className="flex flex-col items-start gap-3 border-t border-hairline px-3 py-4 sm:flex-row sm:items-center sm:gap-4">
        <span
          aria-hidden
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-hairline bg-panel2 text-[18px]"
        >
          {'\u{1F4D8}'}
        </span>

        <p className="min-w-0 flex-1 text-[13.5px] leading-relaxed text-dim">{about}</p>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full shrink-0 rounded-lg border border-crimson/50 bg-crimson/10 px-4 py-2 text-[13.5px] font-bold uppercase tracking-[0.1em] text-crimsonText transition hover:bg-crimson/20 sm:w-auto"
        >
          {hint}
        </button>
      </div>
    );
  }

  return (
    <div className="border-t border-hairline">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5">
        <span className="label truncate">{title}</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="shrink-0 rounded-lg border border-hairline px-2 py-1 text-[13px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
        >
          {close}
        </button>
      </div>

      {/* Высота подобрана так, чтобы ответ ассистента читался целиком, но
          страница под ним оставалась видна. На телефоне -- по высоте экрана,
          иначе кадр внутри кадра становится нечитаемым. */}
      <iframe
        src={src}
        title={title}
        loading="lazy"
        className={cx('w-full border-0 bg-white', 'h-[min(70dvh,34rem)] sm:h-[44rem]')}
      />
    </div>
  );
}
