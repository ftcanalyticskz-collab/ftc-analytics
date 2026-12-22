/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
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
  // Концепт стал главной страницей; старый адрес ведёт на неё.
  async redirects() {
    return [{ source: '/concept/:path*', destination: '/', permanent: false }];
  },
  experimental: {
    optimizePackageImports: ['framer-motion'],
  },
};

export default nextConfig;
