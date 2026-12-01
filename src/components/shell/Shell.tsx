import type { Dict, Lang } from '@/lib/i18n';
import { Sidebar } from '@/components/shell/Sidebar';
import { TopBar } from '@/components/shell/TopBar';
import { SiteFooter } from '@/components/shell/SiteFooter';
import { SmallScreenNotice } from '@/components/shell/SmallScreenNotice';
import { WelcomeTour } from '@/components/shell/WelcomeTour';
import { SeasonBackdrop } from '@/components/shell/SeasonBackdrop';
import { HtmlLang } from '@/components/shell/HtmlLang';

/**
 * Обвязка страницы: меню, шапка, подвал.
 *
 * Вынесена из макета, потому что макетов теперь два. Страницы, которые
 * показывают данные, лежат под сезоном (`/ru/2026/teams`) и берут его из
 * адреса. Страницы, которым сезон не нужен вовсе -- «О проекте», «Правовая
 * информация», описание API, -- остаются без него: сезон в их адресе был бы
 * обещанием, которого страница не выполняет, и плодил бы одинаковые копии
 * для поисковика.
 *
 * Обоим макетам нужна одна и та же обвязка, поэтому она здесь, а не в одном
 * из них.
 */
export function Shell({
  lang,
  season,
  t,
  children,
}: {
  lang: Lang;
  season: number;
  t: Dict;
  children: React.ReactNode;
}) {
  return (
    <>
      <HtmlLang lang={lang} />
      <SeasonBackdrop />

      {/* Пункты админки меню спрашивает само, у /api/admin: чтение куки
          здесь делало динамической каждую страницу сайта. */}
      <Sidebar t={t} season={season} lang={lang} />

      {/* Что это за сайт, при первом заходе. Закрывается навсегда. */}
      <WelcomeTour t={t} />

      {/* Отступ под постоянную колонку меню: на узком экране она выдвижная и
          лежит поверх страницы, на широком стоит всегда и место ей нужно.

          Ширина -- та же переменная, которой живёт сама колонка, поэтому
          страница следует за ней и когда её тянут за край, и когда её
          схлопывают. Запасные 240px в `var()` -- для случая, когда скрипт в
          `<head>` не отработал: тогда отступ просто совпадёт с шириной по
          умолчанию, а не схлопнется в ноль под колонку. */}
      <div className="transition-[padding-left] duration-200 ease-out lg:pl-[var(--ftc-sidebar,240px)]">
        <TopBar t={t} lang={lang} season={season} />
        <SmallScreenNotice text={t.nav.smallScreen} hide={t.nav.smallScreenHide} />
        <div className="shell min-h-[calc(100dvh-8rem)]">{children}</div>
        <div className="shell">
          <SiteFooter t={t} />
        </div>

        {/* Место под плавающую кнопку меню на телефоне. */}
        <div aria-hidden className="h-20 lg:hidden" />
      </div>
    </>
  );
}
