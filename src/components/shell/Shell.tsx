import type { Dict, Lang } from '@/lib/i18n';
import { Sidebar } from '@/components/shell/Sidebar';
import { isAdminView } from '@/lib/adminView';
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
export async function Shell({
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
  const admin = await isAdminView();

  return (
    <>
      <HtmlLang lang={lang} />
      <SeasonBackdrop season={season} />

      <Sidebar t={t} season={season} lang={lang} admin={admin} />

      {/* Что это за сайт, при первом заходе. Закрывается навсегда. */}
      <WelcomeTour t={t} />

      <div className="lg:pl-60">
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
