import { LocaleLink } from '@/components/LocaleLink';
import { Fragment } from 'react';

export interface Crumb {
  label: string;
  href?: string;
}

/**
 * Breadcrumb trail. The platform is a graph people follow several levels deep,
 * so every detail view states where it sits and offers one click back up.
 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px]">
        {items.map((item, index) => (
          <Fragment key={`${item.label}-${index}`}>
            {index > 0 && (
              <li aria-hidden className="text-dim">
                {'\u203A'}
              </li>
            )}
            <li className="min-w-0">
              {item.href ? (
                <LocaleLink href={item.href} className="truncate text-muted transition hover:text-crimsonText">
                  {item.label}
                </LocaleLink>
              ) : (
                <span className="truncate font-medium text-ink" aria-current="page">
                  {item.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
