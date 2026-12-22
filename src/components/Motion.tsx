'use client';

import { useEffect } from 'react';

/**
 * Две вещи, которых CSS не умеет: набегающие числа и рост полосы до доли,
 * которая известна только из данных.
 *
 * Всё остальное движение на сайте -- вход секции, подъём строки, наведение --
 * живёт в globals.css и сюда не заходит. Здесь только то, где нужно
 * посчитать.
 *
 * Правило одно: пока скрипт не дошёл, в разметке уже стоит конечное
 * значение. Без JS страница показывает число, а не ноль, и полосу, а не
 * пустоту -- анимация тут украшение поверх готового, а не способ его
 * показать.
 */

/** Разгон и мягкое торможение: число приходит, а не подъезжает. */
const ease = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

function runCount(el: HTMLElement): void {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;
  const dec = Number(el.dataset.dec ?? 0);
  const started = performance.now();
  const span = 1100;

  const step = (now: number) => {
    const k = Math.min(1, (now - started) / span);
    const value = target * ease(k);
    el.textContent = dec
      ? value.toFixed(dec)
      : Math.round(value).toLocaleString('en-US');
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function Motion() {
  useEffect(() => {
    /**
     * Под «меньше движения» всё должно уже стоять на месте, а не
     * доезжать быстрее. Проставляем конечные значения и уходим.
     */
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const settle = (el: HTMLElement) => {
      if (el.dataset.grow !== undefined) {
        el.style.width = `${el.dataset.grow}%`;
        return;
      }
      const target = Number(el.dataset.count);
      if (!Number.isFinite(target)) return;
      const dec = Number(el.dataset.dec ?? 0);
      el.textContent = dec
        ? target.toFixed(dec)
        : Math.round(target).toLocaleString('en-US');
    };

    const all = [
      ...document.querySelectorAll<HTMLElement>('[data-count],[data-grow]'),
    ];
    if (calm) {
      for (const el of all) settle(el);
      return;
    }

    /**
     * Трогается один раз: `data-ran` ставится до запуска, чтобы строка,
     * которую прокрутили туда-сюда, не считала заново.
     */
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          seen.unobserve(el);
          if (el.dataset.ran !== undefined) continue;
          el.dataset.ran = '';
          if (el.dataset.grow !== undefined) el.style.width = `${el.dataset.grow}%`;
          else runCount(el);
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );

    for (const el of all) {
      if (el.dataset.count !== undefined) el.textContent = '0';
      seen.observe(el);
    }
    return () => seen.disconnect();
  }, []);

  return null;
}
