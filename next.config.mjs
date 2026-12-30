import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

/** The hash of the site's own styles and scripts. Next ones, next address; `next dev` keeps the plain one. */
const uiVersion = () => {
  const dir = new URL('./public/ui3/', import.meta.url), hash = createHash('sha256');
  for (const f of readdirSync(dir).filter((x) => /\.(js|css)$/.test(x)).sort()) hash.update(f).update(readFileSync(new URL(f, dir)));
  return hash.digest('hex').slice(0, 10);
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: { UI_VERSION: process.env.NODE_ENV === 'production' ? uiVersion() : '' },
  async rewrites() { return [{ source: '/v/:version/ui3/:file*', destination: '/ui3/:file*' }]; },
  /**
   * Папка сборки -- своя у каждого, кто запускает `next dev` на этой копии.
   *
   * Разных порта мало: собирают все в один `.next`, и три сервера на одной
   * папке затирают друг другу чанки. Снаружи это выглядит как случайные 500 и
   * пропавшие стили -- страница ссылается на кусок сборки, который только что
   * переписал сосед. Разводятся они переменной, а не портом:
   *
   *   NEXT_DIST_DIR=.next-3002 npx next dev -p 3002
   *
   * Без переменной всё как было, поэтому ни сборка, ни деплой не меняются.
   */
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  // Next.js guesses the workspace root from nearby lockfiles and guessed wrong
  // here, which pulls unrelated files into the deployment's file trace.
  outputFileTracingRoot: import.meta.dirname,
  serverExternalPackages: ['tesseract.js', 'pdf-parse'],
  // The avatar route reads team logos from `public/team-logos` by a path built
  // at request time, which the file trace cannot follow, so they are named here
  // or none of them reach the deployment.
  outputFileTracingIncludes: {
    '/api/avatar/[team]': ['./public/team-logos/**'],
    // Снимок мирового рейтинга читается по пути, собранному на лету
    // (`worldRankingsSnapshot.ts`), а не статичным импортом -- тот же случай,
    // что с логотипами выше, только читают его десятки разных страниц и
    // роутов, а не один.
    '/**': [
      './data/world-rankings/**',
      // Фото роботов ищутся по номеру команды на лету (`teamMedia.ts`) --
      // путь собирается в рантайме, трасса его не видит.
      './public/robots/**',
      // Шаблон главной читается с диска при запросе (`conceptPage.ts`).
      './src/concept/**',
    ],
  },
  // Не сообщаем, на чём собран сайт.
  poweredByHeader: false,
  // Saved provider answers stay on disk only: Next's own copy in memory took up to 50 MB beside src/lib/cache.ts.
  cacheMaxMemorySize: 0,
  // Заголовки безопасности на весь сайт: сайт нельзя встроить в чужую страницу
  // (clickjacking), браузер не угадывает тип файла, ссылки не уносят полный адрес,
  // камера/микрофон/геолокация выключены, только HTTPS.
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      ],
    }, {
      // Ответы API -- данные и картинки: открытые по прямой ссылке, они не должны ничего выполнять.
      source: '/api/:path*',
      headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox" }],
    },
    // Files of `public` came with max-age=0: every page asked for each of them again.
    { source: '/v/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ...['/team-logos/:path*', '/flags/:path*', '/seasons/:path*', '/robots/:path*', '/ui3/:file(.*\\.(?:png|webp|json|bin|woff2))'].map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] })),
    // Next appends a route handler's type as a list, which its own gzip cannot read, so pages and data went out uncompressed. A type set here stays a string.
    ...['/:lang(\\w{2})/:season(\\d{4})/:path*', '/:lang(\\w{2})/:doc(about|legal|terms|cookies)'].map((source) => ({ source, headers: [{ key: 'Content-Type', value: 'text/html; charset=utf-8' }] })),
    ...['/api/concept/:path*', '/api/events/:path*', '/api/event-teams/:path*', '/api/search'].map((source) => ({ source, headers: [{ key: 'Content-Type', value: 'application/json' }] }))];
  },
  // Концепт стал главной страницей; старый адрес ведёт на неё.
  async redirects() {
    return [{ source: '/concept/:path*', destination: '/', permanent: false }];
  },
  experimental: {
    optimizePackageImports: ['framer-motion'],
  },
};

export default nextConfig;
