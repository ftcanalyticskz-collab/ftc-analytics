import { ImageResponse } from 'next/og';
import { recapFonts } from '@/lib/recapAssets';
import { PostFrame, PostHeader, PostFooter, Mark, C, POST_W, POST_H } from '@/lib/postChrome';

/**
 * Instagram heads-up card: a big rewrite is underway, numbers may lag.
 * Same frame as every other post so it reads as us, not a generic notice.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const fonts = await recapFonts();

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader title="Heads up" />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            flex: 1,
            textAlign: 'center',
            gap: 28,
          }}
        >
          <Mark size={96} />
          <span style={{ display: 'flex', fontSize: 64, fontFamily: 'Archivo', color: C.onDark, lineHeight: 1.15 }}>
            Something's coming up
          </span>
          <span
            style={{
              display: 'flex',
              fontSize: 30,
              fontFamily: 'PT Sans',
              color: C.onDarkMuted,
              lineHeight: 1.5,
              maxWidth: 820,
            }}
          >
            We're in the middle of a major update. Some numbers on the site may be temporarily inaccurate or out of
            date while it's underway.
          </span>
          <span style={{ display: 'flex', fontSize: 34, fontFamily: 'Archivo', color: C.red, marginTop: 10 }}>
            Stay tuned. See you soon.
          </span>
        </div>

        <PostFooter />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
