/**
 * How an alliance block is painted in a match row.
 *
 * The winning alliance is filled solid with its own colour and the losing one
 * is left as a faint wash of the same colour. That is the whole idea: the
 * result of a match should be legible from across the room, before any number
 * is read, and a losing alliance should still look like the red or the blue
 * one rather than turning grey.
 *
 * Both match tables -- an event's full list and the one inside a team's event
 * card -- call this, because the two drifted apart once already and a match
 * row that means one thing on one page and another elsewhere is worse than
 * either version.
 *
 * Tailwind reads class names as literal text, so every variant is spelled out
 * here rather than assembled from parts.
 */

export type Alliance = 'red' | 'blue';

/** The block around one alliance's teams. */
export function allianceBlockClass(alliance: Alliance, won: boolean): string {
  if (won) {
    return alliance === 'red'
      ? 'border-allianceRed bg-allianceRed shadow-sm shadow-allianceRed/30'
      : 'border-allianceBlue bg-allianceBlue shadow-sm shadow-allianceBlue/30';
  }

  return alliance === 'red'
    ? 'border-allianceRed/25 bg-allianceRed/[0.07]'
    : 'border-allianceBlue/25 bg-allianceBlue/[0.07]';
}

/** The team number inside that block. */
export function allianceNumberClass(alliance: Alliance, won: boolean): string {
  if (won) return 'text-white';
  return alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue';
}

/** The team name under the number: present, but never competing with it. */
export function allianceNameClass(won: boolean): string {
  return won ? 'text-white/75' : 'text-dim';
}

/**
 * The hover wash on one team inside the block.
 *
 * A pale hover over a solid red fill reads as a rendering fault, so a filled
 * block darkens instead of lightening.
 */
export function allianceHoverClass(won: boolean): string {
  return won ? 'hover:bg-black/20' : 'hover:bg-panel2';
}
