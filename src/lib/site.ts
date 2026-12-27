/**
 * Where this deployment lives, as an absolute origin.
 *
 * A sitemap and the canonical tags have to name the site in full, and the
 * answer differs between a local run, a preview build and production. The
 * explicit variable wins; `RENDER_EXTERNAL_URL` is the address Render gives the service.
 */
export function siteOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, '');

  const render = process.env.RENDER_EXTERNAL_URL;
  if (render) return render.replace(/\/+$/, '');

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
