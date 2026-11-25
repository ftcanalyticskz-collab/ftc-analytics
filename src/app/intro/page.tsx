import type { Metadata } from 'next';
import { IntroReel } from '@/components/IntroReel';
import { introScenes } from '@/lib/intro';
import { isLang } from '@/lib/i18n';
import { currentSeason } from '@/lib/config';
import { siteHost } from '@/lib/site';

/**
 * Вступительный ролик.
 *
 * Лежит вне `[lang]` намеренно: там на каждую страницу надевается шапка с
 * навигацией, а здесь кадр должен быть чистым -- его снимают экраном.
 *
 * Открывать так: `/intro?lang=ru&season=2026&event=KZBUQ`. Турнир задаётся
 * адресом, потому что на двух сценах показан скаутинг и таблица продвижения,
 * а они без турнира пустые; по умолчанию стоит тот, по которому ролик
 * снимали первым.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'FTC Analytics — intro',
  // Это не страница для поиска, а заготовка под запись экрана.
  robots: { index: false, follow: false },
};

export default async function IntroPage({
  searchParams,
}: {
  searchParams: Promise<{
    lang?: string;
    season?: string;
    event?: string;
    hold?: string;
    home?: string;
    controls?: string;
  }>;
}) {
  const query = await searchParams;

  /**
   * По умолчанию английский.
   *
   * Ролик уходит в ленту, а FTC читают по всему миру: русский остаётся на
   * `?lang=ru`, для своих.
   */
  const lang = isLang(query.lang ?? '') ? (query.lang as 'ru' | 'en') : 'en';
  const parsed = Number.parseInt(query.season ?? '', 10);
  const season = Number.isInteger(parsed) ? parsed : currentSeason(new Date());
  const event = (query.event ?? 'KZBUQ').toUpperCase().slice(0, 16);

  /**
   * Пауза перед началом и кнопки -- для записи с экрана.
   *
   * `?hold=14000` держит чёрный кадр, пока включают запись; по этой паузе
   * потом находят начало ролика в записи. `?controls=off` убирает кнопки,
   * чтобы они не попали в кадр.
   */
  const parsedHold = Number.parseInt(query.hold ?? '', 10);
  const hold = Number.isFinite(parsedHold) ? Math.min(60000, Math.max(0, parsedHold)) : 0;

  return (
    <IntroReel
      scenes={introScenes(lang, season, event)}
      // Адрес в концовке можно задать: ролик снимают с localhost, а в кадре
      // должен стоять тот адрес, по которому сайт открывают.
      home={(query.home ?? '').slice(0, 60) || siteHost()}
      hold={hold}
      controls={query.controls !== 'off'}
    />
  );
}
