'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { Panel } from '../ui';

/**
 * Вход в админку.
 *
 * Пароль уходит на сервер и там сверяется; в браузере он нигде не остаётся --
 * ни в адресе, ни в хранилище. Обратно приходит только кука.
 */
export function AdminLogin({ configured, t }: { configured: boolean; t: Dict }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError(null);

    const response = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', password }),
    }).catch(() => null);

    setBusy(false);

    if (response?.ok) {
      setPassword('');
      router.refresh();
      return;
    }

    setError(response?.status === 503 ? t.admin.notConfigured : response?.status === 429 ? 'Too many tries. Wait 15 minutes.' : t.admin.wrongPassword);
  }

  return (
    <Panel title={t.admin.title} bodyClassName="space-y-3">
      <p className="text-[13.5px] leading-relaxed text-muted">{t.admin.subtitle}</p>

      {!configured && (
        <p className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-[13px] text-gold">
          {t.admin.notConfigured}
        </p>
      )}

      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-dim">
            {t.admin.passwordLabel}
          </span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            className="w-full rounded-lg border border-hairline bg-panel2 px-3 py-2 text-[14px] text-ink outline-none transition focus:border-crimson/60"
          />
        </label>

        <button
          type="submit"
          disabled={busy || password.length === 0}
          className="rounded-lg border border-crimson/50 bg-crimson/15 px-4 py-2 text-[13px] font-bold uppercase tracking-[0.08em] text-crimsonText transition hover:bg-crimson/25 disabled:opacity-40"
        >
          {t.admin.enter}
        </button>
      </form>

      {error && <p className="text-[13px] font-semibold text-magma">{error}</p>}
    </Panel>
  );
}
