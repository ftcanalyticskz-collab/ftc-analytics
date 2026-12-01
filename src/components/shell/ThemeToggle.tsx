'use client';

import { useEffect, useState } from 'react';
import type { Theme } from '@/lib/prefs';
import { cx } from '../ui';

/**
 * Переключатель дня и ночи.
 *
 * Тема живёт в атрибуте `data-theme` на `<html>`, который ставит скрипт из
 * `ThemeScript` до первой отрисовки. Здесь мы только читаем его и меняем --
 * никакого запроса на сервер и перерисовки страницы: клик меняет цвета
 * мгновенно, а не через триста миллисекунд.
 *
 * Выбор пишется и в localStorage, и в куку. localStorage -- чтобы скрипт в
 * <head> прочитал его без обращения к серверу; кука -- чтобы выбор пережил
 * чистку хранилища сайта.
 */
export function ThemeToggle({ labels }: { labels: { toLight: string; toDark: string } }) {
  /**
   * На сервере темы нет вовсе, поэтому первая отрисовка всегда рисует
   * «тёмную» и сразу после монтирования читает настоящую. Иначе сервер и
   * клиент выдали бы разную разметку и React пожаловался бы на гидрацию.
   */
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    const current = document.documentElement.getAttribute('data-theme');
    if (current === 'light' || current === 'dark') setTheme(current);
  }, []);

  function toggle() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);

    try {
      window.localStorage.setItem('ftc_theme', next);
    } catch {
      // Приватный режим: останется кука.
    }
    // Год -- столько же, сколько у прежней серверной куки.
    document.cookie = `ftc_theme=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? labels.toLight : labels.toDark}
      title={theme === 'dark' ? labels.toLight : labels.toDark}
      className={cx(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-panel2 text-[14px] transition sm:h-9 sm:w-9 sm:text-[15px]',
        'hover:border-crimson/50 hover:text-crimsonText',
      )}
    >
      <span aria-hidden>{theme === 'dark' ? '☀️' : '\u{1F319}'}</span>
    </button>
  );
}
