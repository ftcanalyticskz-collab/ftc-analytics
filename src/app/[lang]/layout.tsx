import { notFound } from 'next/navigation';
import { isLang } from '@/lib/i18n';
import { SiteJsonLd } from '@/components/SiteJsonLd';
import { Motion } from '@/components/Motion';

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
 * Языковой слой: только проверка языка, без оболочки.
 *
 * Оболочку рисуют слои ниже -- сезонный и информационный. Здесь её быть не
 * должно: макеты вкладываются друг в друга, и пока она стояла и тут, и там,
 * страница получала две шапки и два меню разом.
 */
export default async function LangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  // Чужой язык в адресе -- это не «покажем английский», а несуществующая
  // страница: иначе /xx/about отвечал бы 200 и попадал в поисковую выдачу.
  if (!isLang(lang)) notFound();

  return (
    <>
      {/* Кто мы и как называемся -- один раз на все страницы языка. */}
      <SiteJsonLd lang={lang} />
      {/* Набегающие числа и рост полос -- один слушатель на весь язык, а не
          по компоненту на каждое число. Ничего не рисует. */}
      <Motion />
      {children}
    </>
  );
}
