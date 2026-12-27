import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import Form from 'next/form';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { getEventPage } from '@/lib/event';
import { ADMIN_COOKIE, adminPassword, isAdminToken } from '@/lib/adminAuth';
import { getEventOverride, pendingLogos } from '@/lib/adminStore';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { AdminPanel, type AdminMatch } from '@/components/admin/AdminPanel';
import { AdminToday } from '@/components/admin/AdminToday';
import { DataHealth } from '@/components/admin/DataHealth';
import { LogoSubmissions } from '@/components/admin/LogoSubmissions';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/ui';

/**
 * Служебная страница: её содержимое зависит от куки, и кэшировать её нельзя.
 * Из поиска она тоже закрыта -- её адрес не для всех.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ event?: string; season?: string }>;
}

export default async function AdminPage({ params, searchParams }: PageProps) {
  const { lang: routeLang } = await params;
  const query = await searchParams;
  const { t, season } = await getShellContext(query.season, isLang(routeLang) ? routeLang : undefined);

  /**
   * Пароль спрашивается при каждом открытии страницы: по адресу, по ссылке, при обновлении.
   * Вход действует только внутри уже открытой страницы -- её собственные запросы браузер помечает `empty`.
   */
  const inside = (await headers()).get('sec-fetch-dest') === 'empty';
  const admin = inside && isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);

  if (!admin) {
    return (
      <main className="mx-auto max-w-xl px-3 py-6 sm:px-5">
        <AdminLogin configured={adminPassword() !== null} t={t} />
      </main>
    );
  }

  const code = (query.event ?? '').trim().toUpperCase();
  const page = code ? await getEventPage(season, code).catch(() => null) : null;
  const override = code ? await getEventOverride(code) : {};

  /**
   * Карточки выдают в матче, поэтому править их можно только там, где матч
   * уже есть: до публикации расписания списка нет. Плей-офф тоже здесь --
   * карточку можно получить и в нём.
   */
  const matches: AdminMatch[] = (page?.matches ?? []).map((match) => ({
    key: match.key,
    label: match.label,
    teams: match.participants.map((entry) => ({
      teamNumber: entry.teamNumber,
      name: entry.teamName,
      alliance: entry.alliance,
    })),
  }));

  return (
    <main className="px-3 py-5 sm:px-5">
      <Breadcrumbs items={[{ label: t.admin.title }]} />
      <PageHeader title={t.admin.title} subtitle={t.admin.subtitle} />

      <div className="space-y-3">
        <DataHealth season={season} t={t} />

        <LogoSubmissions logos={await pendingLogos()} t={t} />

        <AdminToday season={season} t={t} />

        <Panel title={t.admin.eventLabel} bodyClassName="space-y-2">
          {/* Переход без перезагрузки: иначе после выбора турнира пароль спросили бы снова. */}
          <Form action={`/${routeLang}/admin`} className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">
              <input
                name="event"
                defaultValue={code}
                placeholder="KZASQ1"
                autoCapitalize="characters"
                className="w-full rounded-lg border border-hairline bg-panel2 px-3 py-2 text-[14px] uppercase text-ink outline-none transition focus:border-crimson/60"
              />
            </label>
            <button
              type="submit"
              className="rounded-lg border border-hairline px-4 py-2 text-[13px] font-bold uppercase tracking-[0.08em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {t.admin.load}
            </button>
          </Form>
          <p className="text-[12px] text-dim">{t.admin.eventHint}</p>
        </Panel>

        {code && !page && (
          <Panel title={code}>
            <p className="text-[13.5px] text-dim">{t.nav.noResults}</p>
          </Panel>
        )}

        {code && page && (
          <AdminPanel
            code={code}
            season={season}
            matches={matches}
            initialStream={override.stream ?? ''}
            initialSlots={override.slots != null ? String(override.slots) : ''}
            initialCards={override.cards ?? {}}
            t={t}
          />
        )}
      </div>
    </main>
  );
}
