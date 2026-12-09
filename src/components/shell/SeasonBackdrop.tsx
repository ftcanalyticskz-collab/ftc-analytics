/**
 * Фон страницы: звёзды и больше ничего.
 *
 * Раньше здесь лежал сезон целиком -- поле сот, красные свечения по углам,
 * залитые ячейки с логотипа BioBuzz, пунктир пчелиных трасс, кометы и ракета.
 * Всё это снято намеренно: сайт читается как таблица цифр, а за цифрами не
 * должно ничего двигаться. Узор под плотной таблицей спорит с ней, подсветка
 * по углам красит числа, и страница кажется темнее, чем есть.
 *
 * Звёзды оставлены: команда 32728 -- Celestial, и это знак сайта, а не
 * сезона. Они точечные, не светятся и плывут медленно настолько, что
 * движение замечают, только если искать.
 *
 * Сезонное оформление лежит в истории git: вернуть -- `git log` по этому
 * файлу. Рисовалось оно инертными SVG и CSS, поэтому ни запросов, ни места в
 * раскладке не стоило и не стоит.
 */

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

export function SeasonBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      {/* Два слоя, плывущие с разной скоростью: так поле не читается плоской
          наклейкой. Оба -- одна закрашенная плитка. */}
      <div className="starfield" style={{ backgroundImage: STARS_FAR, backgroundSize: '420px 420px' }} />
      <div
        className="starfield starfield-near"
        style={{ backgroundImage: STARS_NEAR, backgroundSize: '260px 260px' }}
      />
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
