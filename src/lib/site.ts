/**
 * Where this deployment lives, as an absolute origin.
 *
 * A sitemap and the canonical tags have to name the site in full, and the
 * answer differs between a local run, a preview build and production. The
 * explicit variable wins; `VERCEL_PROJECT_PRODUCTION_URL` is what production
 * is reachable at, whichever deployment is currently promoted.
 */
export function siteOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, '');

  // Netlify сам сообщает адрес сайта: `URL` -- постоянный адрес продакшена,
  // `DEPLOY_PRIME_URL` -- адрес конкретного превью. Без этого превью-сборка
  // называла бы себя продакшеном и уводила бы туда поисковик.
  const netlify = process.env.URL ?? process.env.DEPLOY_PRIME_URL;
  if (netlify) return netlify.replace(/\/+$/, '');

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;

  return 'http://localhost:3000';
}

/**
 * Адрес сайта так, как его пишут людям: без протокола и хвостовой косой.
 *
 * Нужен картинкам и ролику. Раньше во всех них стоял `celestial.org.kz`
 * строкой -- и когда сайт переехал, подпись осталась звать на старый адрес,
 * где лежит прошлая версия. Теперь она берётся из того же места, что и
 * канонические ссылки, и переезд её чинит сам.
 */
export function siteHost(): string {
  return siteOrigin().replace(/^https?:\/\//, '').replace(/\/+$/, '');
}
