'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const SCALE = 1.2;
const BREAKPOINT = 640; // Tailwind `sm`

/**
 * Увеличивает разбор турнира на телефоне, как у FTSee: их карточка --
 * растровая картинка, нарисованная шире экрана и сжатая под контейнер, так
 * её шрифт визуально крупнее нашего при тех же пикселях вёрстки. Здесь тот
 * же эффект без растра: верстаем на 1/SCALE ширины контейнера и растягиваем
 * `transform: scale` обратно до полной -- после `sm` выключается, там карточка
 * и так читается без трюков.
 */
export function ScaleToFitMobile({ children }: { children: ReactNode }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    function update() {
      setActive(window.innerWidth < BREAKPOINT);
    }
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!inner || !active) {
      setHeight(undefined);
      return;
    }
    function measure() {
      setHeight(inner!.offsetHeight * SCALE);
    }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [active]);

  return (
    <div style={height !== undefined ? { height } : undefined}>
      <div
        ref={innerRef}
        style={
          active
            ? { width: `${100 / SCALE}%`, transform: `scale(${SCALE})`, transformOrigin: 'top left' }
            : undefined
        }
      >
        {children}
      </div>
    </div>
  );
}
