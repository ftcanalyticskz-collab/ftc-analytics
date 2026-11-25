/**
 * Полоса кадров анимации знака -- чтобы смотреть её не в движении.
 *
 * Значения считаются теми же, что в `globals.css`: лупа приходит справа
 * снизу и слегка уменьшается, засечки встают последними. Смягчение --
 * приближение той же кривой, что стоит в стилях; для предпросмотра этого
 * довольно, в браузере работает CSS, а не это.
 *
 * Запуск: node scripts/mark-frames.mjs <куда.png>
 */
import sharp from 'sharp';

const VOID = '#0d0e11';
const CRIMSON = '#ce2531';

/** Приближение cubic-bezier(0.22, 1, 0.36, 1). */
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 5);

/** Доля отрезка [from, to], в которой находится момент `t`. */
const span = (t, from, to) => (t - from) / (to - from);

function frame(t) {
  // Лупа: 0% -> 66% движение, прозрачность набирается к 22%.
  const lens = ease(span(t, 0, 0.66));
  const lensX = 24 * (1 - lens);
  const lensY = 18 * (1 - lens);
  const lensScale = 1.2 - 0.2 * lens;
  const lensOpacity = Math.min(1, Math.max(0, span(t, 0, 0.22)));

  // Засечки: 48% -> 84%, прозрачность к 66%.
  const cross = ease(span(t, 0.48, 0.84));
  const crossScale = 1.35 - 0.35 * cross;
  const crossOpacity = Math.min(1, Math.max(0, span(t, 0.48, 0.66)));

  return `
  <g opacity="${lensOpacity.toFixed(3)}" transform="translate(${lensX.toFixed(2)} ${lensY.toFixed(2)}) translate(50 50) scale(${lensScale.toFixed(3)}) translate(-50 -50)">
    <circle cx="42" cy="40" r="28" fill="none" stroke="${CRIMSON}" stroke-width="9"/>
    <path d="M 62 60 L 86 84" stroke="${CRIMSON}" stroke-width="13" stroke-linecap="round"/>
  </g>
  <g opacity="${crossOpacity.toFixed(3)}" transform="translate(42 40) scale(${crossScale.toFixed(3)}) translate(-42 -40)"
     stroke="${CRIMSON}" stroke-width="7" stroke-linecap="round">
    <path d="M 42 5 L 42 19"/>
    <path d="M 42 61 L 42 75"/>
    <path d="M 7 40 L 21 40"/>
    <path d="M 63 40 L 77 40"/>
  </g>`;
}

const moments = [0, 0.2, 0.4, 0.6, 0.8, 1];
const CELL = 180;
const W = CELL * moments.length;
const H = 200;

const cells = moments
  .map((t, index) => `<g transform="translate(${index * CELL + 30} 50) scale(1.2)">${frame(t)}</g>`)
  .join('\n');

const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${VOID}"/>
  ${cells}
</svg>`;

await sharp(Buffer.from(sheet), { density: 300 })
  .resize(W * 2, H * 2)
  .png()
  .toFile(process.argv[2]);

console.log('ok');
