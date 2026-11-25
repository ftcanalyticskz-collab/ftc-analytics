import { flagSrc } from '@/lib/flags';

/**
 * A flag as an image.
 *
 * Emoji flags do not render on Windows, where they degrade to the two bare
 * letters of the country code, so the flag is a 20px-wide PNG served from this
 * app with a 2x source for dense screens. Plain `img` rather than `next/image`:
 * these are a few hundred bytes each and already the right size, so routing
 * them through the image optimiser would only add a request.
 */
export function Flag({ code, title, size = 'md' }: { code: string; title: string; size?: 'sm' | 'md' }) {
  // A match table packs four teams into a cell, so the flag there is smaller
  // than the one beside a page title.
  const width = size === 'sm' ? 14 : 20;
  const height = size === 'sm' ? 11 : 15;

  return (
    <img
      src={flagSrc(code, 40)}
      srcSet={`${flagSrc(code, 40)} 1x, ${flagSrc(code, 80)} 2x`}
      width={width}
      height={height}
      alt=""
      title={title}
      loading="lazy"
      decoding="async"
      style={{ width, height }}
      className="inline-block shrink-0 rounded-[2px] object-cover ring-1 ring-hairline"
    />
  );
}
