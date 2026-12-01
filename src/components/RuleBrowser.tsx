'use client';

import { useMemo, useState } from 'react';
import type { Rule, RuleSection } from '@/lib/rules';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import { cx } from './ui';

/**
 * The manual, searchable.
 *
 * Everything is already on the page -- a hundred and seventy rules is small
 * enough to hold -- so searching is instant and works with no connection. No
 * request, no spinner, no "no results" that actually means the server is down.
 *
 * Each rule keeps its number, because the number is the point. A rules answer
 * without "G205" beside it cannot be checked, argued or shown to a referee.
 */

export interface RuleBrowserLabels {
  placeholder: string;
  all: string;
  /** The chip the browser opens on: the robot-game rules. */
  gameScope: string;
  found: string;
  empty: string;
  hint: string;
}

export function RuleBrowser({
  rules,
  sections,
  labels,
}: {
  rules: Rule[];
  sections: RuleSection[];
  labels: RuleBrowserLabels;
}) {
  const [query, setQuery] = useState('');
  /**
   * Opens on the robot game, not on everything.
   *
   * All 169 rules are here, but three quarters of a page of portfolio limits
   * and venue conduct is not what a game guide should answer with. 'game' is
   * G and R together -- the match, the robot, the field.
   */
  const [prefix, setPrefix] = useState<string | 'all' | 'game'>('game');
  const [open, setOpen] = useState<string | null>(null);

  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    const inSection =
      prefix === 'all'
        ? rules
        : prefix === 'game'
          ? rules.filter((rule) => rule.id.startsWith('G') || rule.id.startsWith('R'))
          : rules.filter((rule) => rule.id.startsWith(prefix));
    if (text.length < 2) return inSection;

    const exact = inSection.filter((rule) => rule.id.toLowerCase() === text);
    if (exact.length > 0) return exact;

    const terms = text.split(/\s+/).filter(Boolean);

    return inSection
      .map((rule) => {
        const haystack = `${rule.id} ${rule.title} ${rule.text}`.toLowerCase();
        if (!terms.every((term) => haystack.includes(term))) return null;

        // A hit in the number or the title says more than one in the body.
        const weight = terms.reduce(
          (total, term) =>
            total +
            (rule.id.toLowerCase().includes(term) ? 8 : rule.title.toLowerCase().includes(term) ? 4 : 1),
          0,
        );
        return { rule, weight };
      })
      .filter((entry): entry is { rule: Rule; weight: number } => entry !== null)
      .sort((a, b) => b.weight - a.weight || a.rule.id.localeCompare(b.rule.id))
      .map((entry) => entry.rule);
  }, [query, prefix, rules]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const rule of rules) map[rule.id[0]] = (map[rule.id[0]] ?? 0) + 1;
    return map;
  }, [rules]);

  return (
    <div className="space-y-3">
      <SearchWrap>
        <SearchIcon size="md" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          type="search"
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          className={searchFieldClass('md')}
        />
      </SearchWrap>

      <div className="scroll-thin flex gap-1.5 overflow-x-auto pb-1">
        <Chip active={prefix === 'game'} onClick={() => setPrefix('game')}>
          {labels.gameScope}{' '}
          <Count
            n={rules.filter((rule) => rule.id.startsWith('G') || rule.id.startsWith('R')).length}
            active={prefix === 'game'}
          />
        </Chip>
        <Chip active={prefix === 'all'} onClick={() => setPrefix('all')}>
          {labels.all} <Count n={rules.length} active={prefix === 'all'} />
        </Chip>
        {sections
          .filter((section) => counts[section.prefix])
          .map((section) => (
            <Chip key={section.prefix} active={prefix === section.prefix} onClick={() => setPrefix(section.prefix)}>
              {section.label} <Count n={counts[section.prefix]} active={prefix === section.prefix} />
            </Chip>
          ))}
      </div>

      <p className="text-[13px] text-dim">
        {shown.length > 0 ? `${shown.length} ${labels.found}` : labels.empty} · {labels.hint}
      </p>

      <ul className="space-y-2">
        {shown.map((rule) => {
          const isOpen = open === rule.id;
          const long = rule.text.length > 260;

          return (
            <li key={rule.id} className="rounded-lg border border-hairline bg-panel2">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : rule.id)}
                aria-expanded={isOpen}
                className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
              >
                <span className="nums shrink-0 rounded bg-crimsonDeep px-1.5 py-0.5 text-[13px] font-extrabold text-white">
                  {rule.id}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-ink">{rule.title}</span>
                  <span className={cx('mt-1 block text-[14px] leading-relaxed text-muted', !isOpen && long && 'line-clamp-2')}>
                    {rule.text}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px] font-bold transition',
        active ? 'bg-crimsonDeep text-white' : 'bg-panel2 text-crimsonText/70 hover:text-crimsonText',
      )}
    >
      {children}
    </button>
  );
}

function Count({ n, active }: { n: number; active: boolean }) {
  return (
    <span className={cx('nums text-[12.5px] font-bold', active ? 'text-white/70' : 'text-dim')}>{n}</span>
  );
}
