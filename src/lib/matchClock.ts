/**
 * Время матча -- как его напечатали организаторы.
 *
 * Провайдер отдаёт местное время турнира без часового пояса. Пропустить его
 * через `new Date` значит сдвинуть на разницу с поясом того, кто смотрит: матч
 * в 9:45 в Алматы показывался бы как 15:45. Поэтому часы и дата читаются прямо
 * из строки и ничего не пересчитывают -- это то же время, что висит в зале.
 */
export interface MatchClock {
  /** День и месяц: «21.11». */
  day: string;
  /** Часы и минуты: «09:45». */
  time: string;
}

export function matchClock(iso: string | null | undefined): MatchClock | null {
  if (!iso) return null;
  const parts = iso.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!parts) return null;
  return { day: `${Number(parts[3])}.${parts[2]}`, time: `${parts[4]}:${parts[5]}` };
}
