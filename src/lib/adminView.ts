import { cookies } from 'next/headers';
import { ADMIN_COOKIE, isAdminToken } from './adminAuth';

/**
 * Вошёл ли в админку тот, кто смотрит страницу.
 *
 * Отдельный модуль, а не повтор двух строк в каждом месте: проверку читают и
 * меню, и страницы, которые оно прячет, и если они разойдутся, меню начнёт
 * врать -- показывать пункт, за которым 404, или прятать доступную страницу.
 */
export async function isAdminView(): Promise<boolean> {
  return isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);
}
