import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Вход в админку.
 *
 * Пароль один и живёт в переменной окружения -- в коде его нет и в репозиторий
 * он не попадает. В куке лежит не он, а его отпечаток: укравший куку получает
 * доступ, но не пароль, и поменять пароль достаточно, чтобы все куки разом
 * перестали подходить.
 *
 * Пользователей здесь нет и не предвидится: страницей пользуется один
 * человек -- тот, кто ведёт турнир. Поэтому ни сессий, ни ролей.
 */

export const ADMIN_COOKIE = 'ftc_admin';
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/** Пароль админки, или null -- тогда страница закрыта для всех. */
export function adminPassword(): string | null {
  const value = process.env.ADMIN_PASSWORD?.trim();
  return value ? value : null;
}

/** Отпечаток пароля: его и кладём в куку. */
export function adminToken(password: string): string {
  return createHmac('sha256', password).update('ftc-admin-v1').digest('hex');
}

/** Сравнение за постоянное время: иначе по времени ответа можно подбирать. */
function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function isAdminPassword(value: unknown): boolean {
  const expected = adminPassword();
  if (!expected || typeof value !== 'string' || value.length === 0) return false;
  return sameToken(adminToken(value), adminToken(expected));
}

/** Подходит ли кука к текущему паролю. */
export function isAdminToken(value: string | undefined): boolean {
  const expected = adminPassword();
  if (!expected || !value) return false;
  return sameToken(value, adminToken(expected));
}
