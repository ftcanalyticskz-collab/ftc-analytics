/**
 * Фон страницы: звёзды, и совсем слабый намёк на игру сезона.
 *
 * Было оформление сезона целиком -- поле сот, свечения по углам, залитые
 * ячейки с логотипа, кометы и ракета -- и оно было снято намеренно: узор
 * спорил с плотной таблицей цифр и красил числа. Урок остался в силе здесь:
 * мотив ниже рисует то же самое неизмеримо тише -- на пару порядков
 * прозрачнее звёзд, той же инертной плиткой, без единого движущегося слоя
 * поверх таблиц.
 *
 * Звёзды остаются сами по себе: команда 32728 -- Celestial, и это знак
 * сайта, а не сезона.
 */
import { seasonInfo } from '@/lib/seasons';

/**
 * Один мотив на игру -- CSS-плитка, без файлов и запросов.
 *
 * Добавлены только игры, для которых мотив напрашивается сам; у остальных
 * сезонов фон остаётся чистым звёздным небом -- придумывать узор без повода
 * не стоит.
 */
const SEASON_MOTIFS: Record<string, { tile: string; size: string }> = {
  // BioBuzz: соты и пчёлы -- сама игра про опыление.
  BioBuzz: {
    tile: [
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='98' viewBox='0 0 56 98'%3E",
      "%3Cpath d='M28 0 56 16 56 49 28 65 0 49 0 16Z' fill='none' stroke='%23f2b705' stroke-width='1'/%3E",
      "%3Cpath d='M28 33 56 49 56 82 28 98 0 82 0 49Z' fill='none' stroke='%23f2b705' stroke-width='1'/%3E",
      "%3C/svg%3E",
    ].join(''),
    size: '56px 98px',
  },
  // Decode: игра про расшифровку -- россыпь мелких рун на решётке.
  Decode: {
    tile: [
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='72' viewBox='0 0 72 72'%3E",
      "%3Cpath d='M36 14v16M28 22h16M20 50h10v10H20zM42 50h10v10H42z' fill='none' stroke='%2300d4a8' stroke-width='1.4'/%3E",
      "%3C/svg%3E",
    ].join(''),
    size: '72px 72px',
  },
  // Into the Deep: вода -- ряды волн.
  'Into The Deep': {
    tile: [
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='40' viewBox='0 0 120 40'%3E",
      "%3Cpath d='M0 20q15 -14 30 0t30 0 30 0 30 0' fill='none' stroke='%232aabee' stroke-width='1.4'/%3E",
      "%3C/svg%3E",
    ].join(''),
    size: '120px 40px',
  },
};

/** Пара пчёл над сотами -- тот же приём, что Большая Медведица у звёзд: один
 * рисунок, не плитка, и его единственное право на внимание -- что он один. */
const BEES = [
  { x: 120, y: 60, r: 0 },
  { x: 210, y: 110, r: -14 },
];

/**
 * Звёзды -- повторяющаяся плитка из радиальных градиентов, а не сотни
 * элементов: один слой, который композитор двигает сам.
 */
const STARS_FAR = [
  'radial-gradient(1px 1px at 40px 60px, var(--star) 50%, transparent)',
  'radial-gradient(1.2px 1.2px at 170px 20px, var(--star) 50%, transparent)',
  'radial-gradient(0.9px 0.9px at 300px 120px, var(--star) 50%, transparent)',
  'radial-gradient(1.2px 1.2px at 90px 300px, var(--star) 50%, transparent)',
  'radial-gradient(1px 1px at 350px 330px, var(--star) 50%, transparent)',
  'radial-gradient(0.8px 0.8px at 230px 240px, var(--star) 50%, transparent)',
  'radial-gradient(1.1px 1.1px at 120px 150px, var(--star) 50%, transparent)',
  'radial-gradient(0.9px 0.9px at 270px 390px, var(--star) 50%, transparent)',
  'radial-gradient(1px 1px at 20px 210px, var(--star) 50%, transparent)',
  'radial-gradient(0.9px 0.9px at 390px 80px, var(--star) 50%, transparent)',
  'radial-gradient(1.1px 1.1px at 190px 350px, var(--star) 50%, transparent)',
  'radial-gradient(0.8px 0.8px at 330px 190px, var(--star) 50%, transparent)',
].join(', ');

/** Несколько тех, что поярче: поле одинаковых точек небом не читается. */
const STARS_NEAR = [
  'radial-gradient(1.6px 1.6px at 60px 40px, var(--star) 50%, transparent)',
  'radial-gradient(1.3px 1.3px at 200px 150px, var(--star) 50%, transparent)',
  'radial-gradient(1.7px 1.7px at 120px 220px, var(--star) 50%, transparent)',
  'radial-gradient(1.2px 1.2px at 240px 60px, var(--star) 50%, transparent)',
].join(', ');

/**
 * Большая Медведица: один рисунок, не плитка -- созвездие в небе одно, а не
 * обои. Линия тоньше волоса и прозрачнее самих звёзд, потому что соединённые
 * точки тянут взгляд сильнее, чем россыпь, а фону тянуть взгляд нельзя (см.
 * комментарий в шапке файла). Сама svg -- обычный элемент DOM, а не
 * data-URI, поэтому переменная в ней меняется вместе с темой как у любого
 * другого узла на странице.
 *
 * Цвет -- `--c-starlight`, не `--star`: единственная нарисованная фигура на
 * сером поле точек, и ровно то место, где бренду («Celestial», искра) можно
 * одолжить цвет без того, чтобы обои за таблицей начали его носить.
 */
const DIPPER_POINTS = '60,40 180,70 300,55 420,140 520,180 640,120 760,90';

export function SeasonBackdrop({ season }: { season?: number }) {
  const motif = season !== undefined ? SEASON_MOTIFS[seasonInfo(season).game] : undefined;

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      {/* Два слоя, плывущие с разной скоростью: так поле не читается плоской
          наклейкой. Оба -- одна закрашенная плитка. */}
      <div className="starfield" style={{ backgroundImage: STARS_FAR, backgroundSize: '420px 420px' }} />
      <div
        className="starfield starfield-near"
        style={{ backgroundImage: STARS_NEAR, backgroundSize: '260px 260px' }}
      />

      {/* Мотив сезона -- на порядок тише звёзд: заметен, только если искать. */}
      {motif && (
        <div
          className="absolute inset-0"
          style={{ backgroundImage: `url("${motif.tile}")`, backgroundSize: motif.size, opacity: 0.05 }}
        />
      )}

      {season !== undefined && seasonInfo(season).game === 'BioBuzz' && (
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.1 }} aria-hidden>
          {BEES.map((bee) => (
            <g key={`${bee.x}-${bee.y}`} transform={`translate(${bee.x} ${bee.y}) rotate(${bee.r})`}>
              <ellipse cx={0} cy={0} rx={7} ry={4} fill="#f2b705" />
              <ellipse cx={-8} cy={-2} rx={5} ry={3} fill="#e8e8e8" opacity={0.6} />
              <ellipse cx={8} cy={-2} rx={5} ry={3} fill="#e8e8e8" opacity={0.6} />
              <path d="M-7 -4 L7 -4 M-5 0 L5 0 M-7 4 L7 4" stroke="#111" strokeWidth={1.4} />
            </g>
          ))}
        </svg>
      )}
      <svg
        style={{
          position: 'absolute',
          top: '4%',
          right: '6%',
          width: 380,
          height: 220,
          opacity: 0.55,
          animation: 'star-drift 420s linear infinite',
        }}
        viewBox="0 0 800 220"
      >
        <polyline
          points={DIPPER_POINTS}
          fill="none"
          stroke="rgb(var(--c-starlight))"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.22"
        />
        {DIPPER_POINTS.split(' ').map((point) => {
          const [x, y] = point.split(',');
          return <circle key={point} cx={x} cy={y} r="1.6" fill="rgb(var(--c-starlight))" />;
        })}
      </svg>
    </div>
  );
}
