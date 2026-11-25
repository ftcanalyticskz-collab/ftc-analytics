import type { Dict } from './i18n';

/**
 * Подпись рекорда на языке страницы.
 *
 * В данных у рекорда есть английская подпись -- она осталась там с тех пор,
 * когда язык был один. Ключ надёжнее: по нему подпись берётся из словаря, а
 * текст из данных остаётся запасным вариантом для ключей, которых в словаре
 * ещё нет.
 */
export function recordLabel(t: Dict, key: string, fallback: string): string {
  const kinds = t.records.kinds as Record<string, string | undefined>;
  return kinds[key] ?? fallback;
}
