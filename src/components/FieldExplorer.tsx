'use client';

import { useState } from 'react';
import type { FieldElement } from '@/lib/biobuzz';
import { ruleById } from '@/lib/rules';
import { FieldModel } from './FieldModel';
import { Lightbox } from './Lightbox';
import { cx } from './ui';

/**
 * The field, element by element.
 *
 * The drawings are FIRST's own, lifted out of the Competition Manual rather
 * than redrawn: the whole field above, and each element's own figure beside
 * its description. A field recreated by eye is the one thing this page must
 * not be -- guessing where a FLOWER sits is how a team plans an auto route
 * against a field that is not the field.
 *
 * Everything shown is from the manual, and each element carries the sections
 * and rules it came from so a claim can be checked.
 */
/**
 * The field as a picture and as a model, without the element list.
 *
 * Kept apart from the explorer below so the page can put these beside the
 * plain-language description of the game -- which is roughly their height --
 * and give the element list the full width it needs. Stacked in one half-width
 * column the two together ran about twice the height of anything next to them,
 * which left a column-high hole down one side of the page.
 */
export function FieldViews({
  field,
  model,
  zoomLabel,
}: {
  field: { src: string; alt: string; caption: string };
  model: {
    src: string;
    label: string;
    openLabel: string;
    note: string;
    zoomIn: string;
    zoomOut: string;
    reset: string;
  };
  zoomLabel: string;
}) {
  return (
    <div className="space-y-2.5">
      {/* The field itself, as the manual draws it. */}
      <Lightbox src={field.src} alt={field.alt} caption={field.caption} closeLabel={zoomLabel} />

      {/* A plain paragraph: a figcaption outside a figure is invalid, and the
          browser moves it, which is what broke hydration on every page that
          renders this. */}
      <p className="-mt-0.5 text-[13px] text-dim">{field.caption}</p>

      {/* The same field, turnable, right under the drawing of it. */}
      <FieldModel
        src={model.src}
        label={model.label}
        openLabel={model.openLabel}
        note={model.note}
        zoomInLabel={model.zoomIn}
        zoomOutLabel={model.zoomOut}
        resetLabel={model.reset}
      />
    </div>
  );
}

export function FieldExplorer({
  elements,
  labels,
}: {
  elements: FieldElement[];
  labels: {
    what: string;
    how: string;
    scores: string;
    refs: string;
    pick: string;
    zoom: string;
    openManual: string;
    manualSection: string;
    manualSectionNote: string;
  };
}) {
  const [openId, setOpenId] = useState(elements[0]?.id ?? '');
  const [shownRef, setShownRef] = useState<string | null>(null);
  const open = elements.find((element) => element.id === openId) ?? elements[0];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[13rem_1fr]">
      <ul className="scroll-thin flex gap-1.5 overflow-x-auto lg:flex-col lg:overflow-visible">
        {elements.map((element) => {
          const active = element.id === open?.id;

          return (
            <li key={element.id} className="shrink-0 lg:shrink">
              <button
                type="button"
                onClick={() => setOpenId(element.id)}
                aria-pressed={active}
                className={cx(
                  'w-full rounded-lg px-3 py-2 text-left text-[14px] font-bold transition',
                  active ? 'bg-crimsonDeep text-white' : 'bg-panel2 text-crimsonText/75 hover:text-crimsonText',
                )}
              >
                {element.name}
              </button>
            </li>
          );
        })}
      </ul>

      {open && (
        <div className="min-w-0 rounded-lg border border-hairline bg-panel2 p-4">
          <h3 className="text-[15px] font-extrabold uppercase tracking-[0.08em] text-ink">{open.name}</h3>

          {/* Text on one side, the manual's own drawing on the other. Stacked
              they pushed the drawing a screen below the words describing it. */}
          <div className="grid gap-x-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0">
          <Block label={labels.what}>{open.what}</Block>
          <Block label={labels.how}>{open.how}</Block>

          {open.scores.length > 0 && (
            <div className="mt-3">
              <p className="label">{labels.scores}</p>
              <ul className="mt-1 space-y-1">
                {open.scores.map((line) => (
                  <li key={line} className="flex gap-2 text-[14px] text-muted">
                    <span aria-hidden className="mt-[0.5rem] h-1 w-1 shrink-0 rounded-full bg-crimson" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="label">{labels.refs}</span>
            {open.refs.map((ref) => (
              <button
                key={ref}
                type="button"
                onClick={() => setShownRef(shownRef === ref ? null : ref)}
                aria-expanded={shownRef === ref}
                className="nums rounded bg-crimsonDeep px-1.5 py-0.5 text-[12.5px] font-extrabold text-white transition hover:opacity-85"
              >
                {ref}
              </button>
            ))}
          </div>

          {/* The reference, opened in place.
              A lettered reference is a rule and we hold its text, so it is
              shown word for word. A numbered one is a section of the manual,
              which we do not hold -- so it says what it is and sends you to
              the manual rather than paraphrasing a section from memory. */}
          {shownRef &&
            (() => {
              const rule = ruleById(shownRef);

              return (
                <div className="mt-2 rounded-lg border border-crimson/40 bg-crimson/5 p-3">
                  {rule ? (
                    <>
                      <p className="text-[14px] font-bold text-ink">
                        <span className="nums mr-2 rounded bg-crimsonDeep px-1.5 py-0.5 text-[12.5px] font-extrabold text-white">
                          {rule.id}
                        </span>
                        {rule.title}
                      </p>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{rule.text}</p>
                    </>
                  ) : (
                    <p className="text-[14px] leading-relaxed text-muted">
                      <strong className="text-ink">{labels.manualSection.replace('{ref}', shownRef)}</strong>
                      {' — '}
                      {labels.manualSectionNote}{' '}
                      <a
                        href="https://www.firstinspires.org/resource-library/ftc/game-and-season-info"
                        target="_blank"
                        rel="noreferrer noopener"
                        className="font-semibold text-crimsonText underline decoration-dotted"
                      >
                        {labels.openManual}
                      </a>
                      .
                    </p>
                  )}
                </div>
              );
            })()}

          </div>

          {open.image && (
            <div className="mt-3 xl:mt-0 xl:self-start">
              <Lightbox
                src={open.image}
                alt={open.imageAlt ?? open.name}
                caption={open.imageAlt}
                className="block max-h-[26rem] w-full object-contain"
                closeLabel={labels.zoom}
              />
            </div>
          )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

function Block({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <p className="label">{label}</p>
      <p className="mt-1 text-[14px] leading-relaxed text-muted">{children}</p>
    </div>
  );
}
