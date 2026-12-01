'use client';

import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';

/**
 * The field in 3D, turned here rather than somewhere else.
 *
 * FIRST publishes the field as a 35 MB STEP assembly and as an Onshape
 * document. Neither works on a page: a browser cannot open STEP, and the
 * Onshape embed renders a blank white frame. So the CAD is converted once --
 * every solid tessellated and simplified on its own, never merged first -- and
 * shipped as a 5 MB model this page loads itself, carrying the CAD's own
 * colours: the grey tiles, the frame, and the sixty red and sixty blue parts
 * that say which half is whose.
 *
 * It loads on demand. Nobody should pay five megabytes for a page they opened
 * to read a scoring table.
 */

const VIEWER_SRC = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';

export function FieldModel({
  src,
  label,
  openLabel,
  note,
  zoomInLabel = 'Zoom in',
  zoomOutLabel = 'Zoom out',
  resetLabel = 'Reset the view',
}: {
  src: string;
  label: string;
  openLabel: string;
  note: string;
  zoomInLabel?: string;
  zoomOutLabel?: string;
  resetLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLElement | null>(null);
  /** The distance the buttons are steering towards, which the camera is still gliding to. */
  const target = useRef<number | null>(null);

  /**
   * Zoom by buttons as well as by pinching.
   *
   * model-viewer zooms on the scroll wheel and on a pinch, and neither is
   * obvious on a phone or available on a trackpad someone is not sure about.
   * The orbit's third component is the camera's distance from the model, so
   * stepping it is the whole of it.
   */
  function zoom(factor: number) {
    const node = viewer.current as (HTMLElement & {
      getCameraOrbit?: () => { theta: number; phi: number; radius: number };
    }) | null;
    const orbit = node?.getCameraOrbit?.();
    if (!node || !orbit) return;

    /**
     * Step from the last target, not from where the camera is now.
     *
     * model-viewer eases towards a new orbit over a few hundred milliseconds,
     * so a second press during that glide read a radius still most of the way
     * back at the old one and computed the same step again -- two presses of
     * zoom out moved as far as one.
     */
    const from = target.current ?? orbit.radius;
    const radius = Math.min(40, Math.max(1.5, from * factor));
    target.current = radius;

    // setAttribute, not the property. Assigning `cameraOrbit` left the
    // attribute reading its original value and the camera where it was --
    // the same way assigning `src` never loaded the model. The attribute is
    // what model-viewer actually watches.
    node.setAttribute('camera-orbit', `${orbit.theta}rad ${orbit.phi}rad ${radius}m`);
  }

  /** Back to the angle it opened at, for anyone who has turned it inside out. */
  function reset() {
    target.current = null;
    viewer.current?.setAttribute('camera-orbit', '38deg 62deg auto');
  }

  useEffect(() => {
    if (!open || ready) return;

    if (customElements.get('model-viewer')) {
      setReady(true);
      return;
    }

    const script = document.createElement('script');
    script.type = 'module';
    script.src = VIEWER_SRC;
    script.onload = () => setReady(true);
    script.onerror = () => setFailed(true);
    document.head.appendChild(script);
  }, [open, ready]);

  /**
   * The element is built here, by hand, rather than written as JSX.
   *
   * React sets a custom element's `src` as a property when the element defines
   * one, and it was doing that in the same tick the element was registered. A
   * property set on an element that has not upgraded yet becomes an own
   * property, which then shadows the accessor the upgrade installs -- so
   * model-viewer's setter never ran, no attribute was written, and the model
   * was never even requested. The viewer sat there empty with nothing in the
   * network log to explain it.
   *
   * Creating the element after the definition exists and setting attributes
   * removes the race rather than hoping to win it.
   */
  useEffect(() => {
    if (!ready || !host.current) return;

    const node = host.current;
    node.replaceChildren();

    const viewerEl = document.createElement('model-viewer');
    for (const [name, value] of [
      ['src', src],
      ['alt', label],
      // Fetch it now. The default waits for the element to scroll into view,
      // and this element only exists because somebody pressed a button asking
      // for it -- so it would sit empty, with nothing in the network log,
      // until they happened to scroll it into the middle of the screen.
      ['loading', 'eager'],
      ['reveal', 'auto'],
      ['camera-controls', ''],
      ['auto-rotate', ''],
      ['auto-rotate-delay', '600'],
      ['rotation-per-second', '18deg'],
      ['touch-action', 'pan-y'],
      ['shadow-intensity', '1'],
      ['shadow-softness', '0.8'],
      ['environment-image', 'neutral'],
      // 1.1 washed the field out: the tiles, the frame and the alliance
      // colours all came back as one bright white. At 0.72 with neutral tone
      // mapping the greys separate and the red and blue hold their colour.
      ['exposure', '0.72'],
      ['tone-mapping', 'neutral'],
      // Start looking down at it from a corner, the way the manual draws it,
      // and let the viewer work out the distance from the model's own size.
      ['camera-orbit', '38deg 62deg auto'],
      // Only the vertical angle is bounded: keeping the camera above the
      // floor stops the field being viewed from underneath. The radius is
      // left open, because `auto` on both bounds pins it to the distance the
      // model was framed at and there is then nothing to zoom.
      ['min-camera-orbit', 'auto 0deg 1.5m'],
      ['max-camera-orbit', 'auto 92deg 40m'],
    ]) {
      viewerEl.setAttribute(name, value);
    }
    viewerEl.style.cssText = 'width:100%;height:100%;background-color:transparent;';
    viewerEl.addEventListener('error', () => setFailed(true));

    node.appendChild(viewerEl);
    viewer.current = viewerEl;
    target.current = null;

    return () => node.replaceChildren();
  }, [ready, src, label]);

  /**
   * A window rather than something that grows in place.
   *
   * Opened inline the viewer added half a screen to the column it sat in,
   * which pushed the panel beside it out of line and left a hole down the
   * other side of the page. In a window it costs the layout nothing, it gets
   * the whole screen to be turned in, and it closes again.
   */
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-hairline bg-panel2/40 px-3 py-2.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:bg-panel2 hover:text-crimsonText"
      >
        {'▣'} {openLabel}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={openLabel}
        subtitle={note}
        size="full"
        bodyClassName="p-0"
      >
        <div className="relative h-full w-full bg-gradient-to-b from-panel2 to-carbon">
          {failed ? (
            <p className="grid h-full place-items-center px-4 text-center text-[13.5px] text-dim">{note}</p>
          ) : (
            <>
              <div ref={host} className="h-full w-full">
                {!ready && <p className="grid h-full place-items-center text-[13.5px] text-dim">{'…'}</p>}
              </div>

              {ready && (
                <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
                  <ZoomButton label={zoomInLabel} onClick={() => zoom(1 / 1.3)}>
                    {'+'}
                  </ZoomButton>
                  <ZoomButton label={zoomOutLabel} onClick={() => zoom(1.3)}>
                    {'−'}
                  </ZoomButton>
                  <ZoomButton label={resetLabel} onClick={reset}>
                    {'⌂'}
                  </ZoomButton>
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </>
  );
}

/** One of the three controls over the model's bottom-right corner. */
function ZoomButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 place-items-center rounded-lg border border-hairline bg-carbon/90 text-[15px] font-bold text-muted backdrop-blur transition hover:border-crimson/50 hover:text-crimsonText"
    >
      {children}
    </button>
  );
}
