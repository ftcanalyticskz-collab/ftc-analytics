import type { ReactNode } from 'react';

/** Consistent page masthead: title, subtitle, optional actions. */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-2.5 flex flex-wrap items-end justify-between gap-2 sm:mb-4 sm:gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="mb-0.5 flex flex-wrap items-center gap-1.5 sm:mb-1 sm:gap-2">{eyebrow}</div>}
        <h1 className="text-[18px] font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted sm:mt-1 sm:line-clamp-none sm:text-[14px]">{subtitle}</p>}
      </div>
      {actions && (
        /* На телефоне блок действий занимает всю ширину и даёт себя сжать.
           С `shrink-0` он упирался в собственную ширину и растягивал всю
           страницу за край экрана: вместе с ним уезжал красный блок ранга,
           и место в мире обрезалось на половине числа. */
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}
