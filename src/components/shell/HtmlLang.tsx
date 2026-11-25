'use client';

import { useEffect } from 'react';
import type { Lang } from '@/lib/i18n';

/**
 * Проставляет `lang` на `<html>`.
 *
 * Корневой каркас языка не знает -- он общий для обоих и поэтому может быть
 * собран один раз. Атрибут всё равно нужен: по нему экранные читалки
 * выбирают произношение, а браузер -- правила переноса.
 *
 * Делается после монтирования, а не в разметке: иначе язык пришлось бы
 * прокидывать в корневой слой, и вся экономия на этом бы и кончилась.
 */
export function HtmlLang({ lang }: { lang: Lang }) {
  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
  }, [lang]);

  return null;
}
