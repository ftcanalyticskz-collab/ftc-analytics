import snapshot from '@/data/team-social.json';

/**
 * A team's social presence and its photo, beyond what FIRST publishes.
 *
 * FIRST publishes a single `website` field, empty for most teams, and its API
 * has no avatar endpoint at all -- so a profile built only on official data
 * shows no way to find the team and no picture of it.
 *
 * Этот файл был снимком чужого сайта-агрегатора и 26 ноября 2026 очищен по
 * требованию его автора. Собран заново 30 ноября 2026 и только из
 * официального реестра FIRST: `scripts/fetch-team-social.mjs` читает поле
 * `website`, которое команда заполняет сама при регистрации, и берёт хэндл
 * там, где эта ссылка ведёт на instagram.com.
 *
 * Отсюда и объём: из пятнадцати тысяч команд сезона инстаграм в реестре
 * указали около тысячи. Это меньше, чем было в чужом снимке, и это ровно то,
 * что команды опубликовали сами.
 *
 * `photos` -- официальные аватарки с портала FIRST. У API аватарок нет (501 на
 * любой путь), но полный список сезона FIRST публикует сам: CSS-спрайт
 * `ftc-scoring.firstinspires.org/avatars/composed/{сезон+1}.css`, подключённый
 * к каждой странице команды на ftc-events.firstinspires.org. Его читает
 * `scripts/fetch-team-avatars.mjs`. Команда без аватарки доходит до знака
 * FIRST: пустая плитка честнее чужой картинки.
 *
 * Каждая запись несёт свой источник, дату и отметку проверки, чтобы было
 * видно, откуда она взялась. Источником может быть официальный FIRST, сайт
 * самой команды, её подтверждённый аккаунт или сторонняя команда-страница
 * (например, чужой сайт-агрегатор) -- `verified` остаётся false, пока запись
 * не сверил человек.
 */

/** Один факт о команде вместе с тем, откуда он взят. */
interface Sourced<T> {
  value: T;
  /** Кто это опубликовал, например `official FIRST` или `team website`. */
  source: string;
  /** Страница или адрес, с которого прочитано. */
  url: string;
  /** Дата сбора, ISO. */
  takenAt: string;
  /** `false`, пока человек не сверил запись с официальным источником. */
  verified: boolean;
}

export interface TeamSocial {
  /** Instagram handle without the `@`, when one is published. */
  instagram: string | null;
  /** Where the handle came from, e.g. `official FIRST`. */
  instagramSource: string | null;
  /** The team's photo, official avatar or community photo, when there is one. */
  photo: string | null;
}

interface Snapshot {
  takenAt: string;
  handles: Record<string, Sourced<string>>;
  photos: Record<string, Sourced<string>>;
}

const data = snapshot as Snapshot;

/** When the snapshot was taken, for the note under the links. */
export const socialTakenAt = data.takenAt;

export function getTeamSocial(teamNumber: number): TeamSocial {
  const key = String(teamNumber);
  return {
    instagram: data.handles[key]?.value ?? null,
    instagramSource: data.handles[key]?.source ?? null,
    photo: data.photos[key]?.value ?? null,
  };
}

/** The team's photo URL, or nothing. Used by the avatar route. */
export function teamPhotoUrl(teamNumber: number): string | null {
  return data.photos[String(teamNumber)]?.value ?? null;
}

export function instagramUrl(handle: string): string {
  return `https://www.instagram.com/${encodeURIComponent(handle)}/`;
}
