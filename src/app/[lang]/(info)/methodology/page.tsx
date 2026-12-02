import type { Metadata } from 'next';
import type { ProviderName } from '@/lib/types';
import { getShellContext } from '@/lib/prefs.server';
import { isLang } from '@/lib/i18n';
import { PageHeader } from '@/components/PageHeader';
import { Panel, SourceBadge } from '@/components/ui';

export const metadata: Metadata = { title: 'Methodology' };

/** Same reasoning as About: this changes with the game manual, not per visit. */
export const revalidate = 3600;

interface PageProps {
  params: Promise<{ lang: string }>;
}

/** The glossary's own three-way split maps onto the provider type SourceBadge already reads. */
const PROVIDER: Record<'official' | 'scout' | 'derived', ProviderName> = {
  official: 'ftc-events',
  scout: 'ftc-scout',
  derived: 'derived',
};

export default async function MethodologyPage({ params }: PageProps) {
  const { lang: routeLang } = await params;
  const { t } = await getShellContext(undefined, isLang(routeLang) ? routeLang : undefined);
  const g = t.glossary;

  return (
    <main className="max-w-4xl px-3 py-5 sm:px-5">
      <PageHeader title={g.title} subtitle="FTC Analytics" />

      <div className="space-y-4">
        <Panel bodyClassName="text-[14px] leading-relaxed text-muted">
          <p>{g.footer}</p>
        </Panel>

        <Panel title={g.title} bodyClassName="divide-y divide-hairline">
          {g.terms.map((row) => (
            <div key={row.term} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-4">
              <div className="flex shrink-0 items-start gap-2 sm:w-48">
                <SourceBadge source={PROVIDER[row.source]} />
                <span className="font-semibold text-ink">{row.term}</span>
              </div>
              <p className="text-[13.5px] leading-relaxed text-muted">{row.what}</p>
            </div>
          ))}
        </Panel>
      </div>
    </main>
  );
}
