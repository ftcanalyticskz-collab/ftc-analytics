import type { Metadata } from 'next';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/ui';

export const metadata: Metadata = { title: 'API' };

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/api/search?q=<text>&season=<year>',
    what: 'Live search across teams and events. Returns { teams, events, query }.',
  },
  {
    method: 'POST',
    path: '/api/upload-schedule',
    what: 'multipart/form-data with "file" (PNG, JPG, WEBP, PDF) and optional "team". Runs OCR, parses the schedule and cross-checks it against the official one.',
  },
  {
    method: 'POST',
    path: '/api/prefs',
    what: 'Stores interface preferences: { lang } and/or { season }.',
  },
];

/**
 * Страница одинакова для всех и меняется раз в сезон, поэтому её держит CDN.
 */
export const revalidate = 3600;

interface PageProps {
  params: Promise<{ lang: string }>;
}

export default async function ApiDocsPage({ params }: PageProps) {
  const { lang: routeLang } = await params;
  const { t } = await getShellContext(undefined, isLang(routeLang) ? routeLang : undefined);

  return (
    <main className="max-w-4xl px-3 py-5 sm:px-5">
      <PageHeader title={t.nav.api} subtitle="HTTP endpoints exposed by this instance" />

      <Panel title={t.nav.api} bodyClassName="space-y-3">
        {ENDPOINTS.map((entry) => (
          <div key={entry.path} className="rounded-lg border border-hairline bg-panel2/40 p-3">
            <p className="nums text-[13.5px]">
              <span className="mr-2 rounded bg-crimson/15 px-1.5 py-0.5 text-[12.5px] font-bold text-crimsonText">{entry.method}</span>
              <span className="font-semibold text-ink">{entry.path}</span>
            </p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{entry.what}</p>
          </div>
        ))}
      </Panel>
    </main>
  );
}
