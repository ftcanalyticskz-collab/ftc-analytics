import Link from 'next/link';
import { Mark } from '@/components/shell/Mark';

/**
 * Страница вне любого известного маршрута.
 *
 * Корневая, без шапки и меню: они живут в `[lang]/layout.tsx`, где известен
 * язык, а сюда Next попадает как раз тогда, когда ни один сегмент маршрута не
 * совпал -- языка в адресе может не быть вовсе. Текст поэтому по-английски,
 * как и остальной сайт по умолчанию.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <Mark size={40} className="text-crimson" />
      <h1 className="nums text-5xl font-black tracking-tight text-ink">404</h1>
      <p className="max-w-sm text-[15px] text-muted">
        This page doesn&rsquo;t exist. The team, event or link may be wrong, or the page has moved.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-lg border border-hairline bg-panel2 px-4 py-2 text-[14px] font-semibold text-ink transition hover:border-crimson/40"
      >
        Back to Team Rating
      </Link>
    </main>
  );
}
