import { dict, isLang, DEFAULT_LANG } from '@/lib/i18n';
import { CURRENT_SEASON } from '@/lib/seasons';
import { Shell } from '@/components/shell/Shell';

/**
 * Страницы, которым сезон не нужен: «О проекте», правовая информация,
 * описание API.
 *
 * Сезона в их адресе нет намеренно -- он обещал бы, что страница от него
 * зависит, и плодил бы для поисковика одинаковые копии под каждый год. Но
 * оболочке сезон всё равно нужен, чтобы ссылки в меню куда-то вели, и она
 * получает текущий.
 */
export const revalidate = 3600;

export default async function InfoLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const safe = isLang(lang) ? lang : DEFAULT_LANG;

  return (
    <Shell lang={safe} season={CURRENT_SEASON} t={dict(safe)}>
      {children}
    </Shell>
  );
}
