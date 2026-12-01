/**
 * Резолвер расширений для проверок на Node.
 *
 * Код проекта пишет импорты без расширения (`./seasons`) -- так требует
 * сборщик. Node так не умеет и падает с ERR_MODULE_NOT_FOUND, поэтому для
 * скриптов-проверок, которые читают `.ts` напрямую, расширение дописывается
 * здесь. Нужен только проверкам: в сборку этот файл не входит.
 */
export async function resolve(specifier, context, next) {
  if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
    for (const ext of ['.ts', '.tsx', '.js', '.mjs']) {
      try {
        return await next(specifier + ext, context);
      } catch {
        // Следующее расширение.
      }
    }
  }
  return next(specifier, context);
}
