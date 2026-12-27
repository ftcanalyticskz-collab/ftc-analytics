'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { PendingLogo } from '@/lib/adminStore';
import { Panel } from '../ui';

/**
 * Логотипы, присланные с профилей команд, одним списком.
 *
 * Approve публикует картинку: `/api/avatar` начинает отдавать её этой команде
 * сразу, без файла в `public/team-logos` и без деплоя. Reject только снимает
 * запись со счётчика, ничего не публикуя.
 */
export function LogoSubmissions({ logos, t }: { logos: PendingLogo[]; t: Dict }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  // Кнопка «назад» достаёт страницу из памяти браузера уже открытой: перезагружаем, чтобы снова спросили пароль.
  useEffect(() => {
    const back = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  async function act(action: 'reviewLogo' | 'approveLogo', id: string) {
    setBusy(id);
    await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, id }),
    }).catch(() => null);
    setBusy(null);
    router.refresh();
  }

  if (logos.length === 0) return null;

  return (
    <Panel title={`${t.admin.logosTitle} (${logos.length})`} bodyClassName="space-y-2">
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {logos.map((logo) => (
          <li
            key={logo.id}
            className="flex items-center gap-3 rounded-lg border border-hairline bg-panel2/50 p-2"
          >
            <img
              src={logo.dataUrl}
              alt=""
              className="h-12 w-12 shrink-0 rounded-md bg-panel object-contain"
            />
            <div className="min-w-0 flex-1">
              <span className="nums block text-[13.5px] font-bold text-ink">{logo.teamNumber}</span>
              <span className="block truncate text-[12px] text-dim">
                {logo.fileName} · {(logo.byteSize / 1024).toFixed(0)} KB
              </span>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => act('approveLogo', logo.id)}
                disabled={busy === logo.id}
                className="rounded-lg border border-flare/40 bg-flare/10 px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.06em] text-flare transition hover:bg-flare/20 disabled:opacity-40"
              >
                {t.admin.logoApprove}
              </button>
              <button
                type="button"
                onClick={() => act('reviewLogo', logo.id)}
                disabled={busy === logo.id}
                className="rounded-lg border border-hairline px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.06em] text-muted transition hover:border-crimson/50 hover:text-crimsonText disabled:opacity-40"
              >
                {t.admin.logoReviewed}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
