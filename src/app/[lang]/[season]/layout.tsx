import { notFound } from 'next/navigation';
import { dict, isLang } from '@/lib/i18n';
import { isKnownSeason } from '@/lib/seasons';
import { Shell } from '@/components/shell/Shell';

/**
 * Пустой список -- не «ни одной страницы», а «собрать при первом заходе и
 * держать в общем кэше». Без этой функции Next 15 считает любой адрес с
 * [lang]/[season] динамическим и рисует его заново на каждый заход, даже
 * /about без единого запроса к данным (проверено сборкой: dynamicRoutes был
 * пуст, Cache-Control: no-store).
 */
export function generateStaticParams() {
  return [];
}

/**
 * Сезонный слой.
 *
 * Сезон переехал из куки в адрес, и это не про красоту ссылок.
 *
 * Пока сезон лежал в куке, один и тот же адрес `/ru/teams` отдавал разное
 * разным людям. Такой ответ нельзя положить в общий кэш -- иначе чужой выбор
 * достался бы соседу, -- поэтому каждая страница собиралась заново на каждый
 * заход. Отсюда и секунды ожидания, и счёт за вызовы функций.
 *
 * Та же кука делала ссылки лживыми: присланный другу `/ru/teams` показывал
 * ему его сезон, а не тот, о котором шла речь. Поисковик, приходящий вовсе
 * без куки, видел третий.
 *
 * Сезон именно в пути, а не в `?season=`: Netlify считает ключ кэша без
 * параметров запроса, и кэшированная страница 2026 года доставалась бы тем,
 * кто просит 2025. Это не домысел -- ровно так на этом сайте ломался поиск.
 */
export default async function SeasonLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string; season: string }>;
}) {
  const { lang, season } = await params;
  if (!isLang(lang)) notFound();

  const year = Number.parseInt(season, 10);
  // Неизвестный сезон -- несуществующая страница, а не повод молча показать
  // текущий: иначе /ru/1999/teams отвечал бы 200 данными за 2026-й.
  if (!isKnownSeason(year)) notFound();

  return (
    <Shell lang={lang} season={year} t={dict(lang)}>
      {children}
    </Shell>
  );
}
