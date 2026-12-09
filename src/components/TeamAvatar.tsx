/**
 * The square tile beside a team's number.
 *
 * Served by `/api/avatar`, which answers with the official FIRST avatar when
 * credentials are configured and a generated monogram otherwise -- so this is
 * always a plain `img` that cannot render as a broken image.
 */
export function TeamAvatar({
  teamNumber,
  size = 24,
  glow = false,
}: {
  teamNumber: number;
  /**
   * Не используется и остаётся только ради зовущих: маршрут сезона не читает,
   * а протаскивать его через ленту и поиск ради мёртвого значения незачем.
   */
  season?: number;
  /** 64 -- для карточки команды, где знак стоит сам по себе. */
  size?: 20 | 24 | 32 | 40 | 64;
  /**
   * Тихое свечение искрой бренда вокруг плитки.
   *
   * Только для профиля команды -- знак там стоит один, без соседей по
   * таблице, и имеет право на акцент. В списках и строках рейтинга та же
   * плитка повторяется десятками, и свечение на каждой стало бы обоями
   * вместо акцента, поэтому проп по умолчанию выключен.
   */
  glow?: boolean;
}) {
  return (
    <img
      // No season in the URL: the route never read it, and a query string
      // that varies per season split the cache for the same picture.
      // `?v=` is the one exception -- a single fixed value, bumped only to
      // force every edge node to drop what it cached before a bulk logo
      // change, not to vary per request.
      src={`/api/avatar/${teamNumber}?v=2`}
      width={size}
      height={size}
      alt=""
      loading="lazy"
      decoding="async"
      style={{
        width: size,
        height: size,
        boxShadow: glow
          ? '0 0 0 1px rgb(var(--c-starlight) / 0.4), 0 0 14px 1px rgb(var(--c-starlight) / 0.25)'
          : undefined,
      }}
      className="shrink-0 rounded-md bg-panel2 object-cover"
    />
  );
}
