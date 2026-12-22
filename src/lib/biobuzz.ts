/**
 * BIOBUZZ, as the manual describes it.
 *
 * Every figure, name and dimension below is transcribed from the 2026-2027
 * Competition Manual, revision TU07 -- the match structure from 10.1, the point
 * values from Table 10-2, the ranking thresholds from Table 10-3, and the field
 * elements from sections 9.6 to 9.8. Nothing here is from memory or inferred
 * from how previous games worked.
 *
 * The rule numbers on each element are the manual's own, so a claim made on the
 * page can be checked against the rule that backs it.
 */

export const GAME = {
  name: 'BIOBUZZ',
  season: 2026,
  years: '2026-27',
  manualVersion: 'TU07',
  manualUrl: 'https://www.firstinspires.org/resource-library/ftc/game-and-season-info',
  /**
   * The manual itself, as FIRST serves it.
   *
   * Their own always-current copy -- it answers with the file TU07 came from,
   * `Content-Disposition: inline`, and no framing restriction -- so the guide
   * shows it rather than hosting a copy that goes stale at the next revision.
   */
  manualPdfUrl: 'https://ftc-resources.firstinspires.org/file/ftc/game/manual',
  /**
   * The same manual at its season address, for opening at FIRST.
   *
   * Byte for byte the same file as `manualPdfUrl` -- both answer with
   * BIOBUZZ_Competition_Manual_TU07.pdf at 7,084,121 bytes -- but this one is
   * pinned to the season rather than to whatever is current, which is what a
   * link somebody keeps should be.
   */
  manualSeasonUrl: 'https://ftc-resources.firstinspires.org/ftc/archive/2027/game/manual',
  /**
   * Where the kickoff broadcast and the game animation live.
   *
   * FIRST's own season page rather than a video id: the manual carries no
   * video link, and a guessed YouTube id is a dead or wrong video on a page
   * whose whole point is that its facts can be checked.
   */
  seasonUrl: 'https://www.firstinspires.org/robotics/ftc/game-and-season',
  /** The season kickoff, embedded in The Game. */
  kickoffVideoId: 'sUH3z5a5S9I',
  /**
   * FIRST's own field tour, and where the field itself is published.
   *
   * Taken from the 2026-27 Playing Field page rather than searched for, so
   * each one is the link FIRST publishes for this season.
   */
  fieldTourVideoId: '47X9sYnPijw',
  fieldResourcesUrl: 'https://ftc-resources.firstinspires.org/ftc/archive/2027/field',
  /** FIRST's own assistant, answering from the Competition Manual. */
  chatbotUrl: 'https://ftc-cmchatbot.firstinspires.org/',
  fieldCadUrl:
    'https://cad.onshape.com/documents/a355e772e3d24813de7852ee/w/f106353168f1f92100b81259/e/95d1e1e442b4138cccaf2d73',
  /** 10.1 MATCH Overview, quoted in substance. */
  objective:
    'Robots collect POLLEN and NECTAR and move them to their GARDEN, place them into the FLOWERS, and LAUNCH them into their CELLS to cause a HIVE TIP. Each HIVE TIP releases one of five NECTAR staged in the ALLIANCE AREA; with 60 seconds left, all remaining NECTAR may enter. Robots finish by claiming FLOWERS with NECTAR and returning to their LOADING ZONE.',
} as const;

/** 10.1: a 30-second AUTO, an 8-second transition, then a 2-minute TELEOP. */
/**
 * The game in plain words.
 *
 * The manual is written to be unambiguous, not to be read quickly, and quoting
 * it at someone who has never seen the game does not teach them the game. Each
 * line here says the same thing in the words people actually use, and the
 * manual's own wording is a tap away in the rule database.
 */
export const PLAIN_GAME: { q: string; a: string }[] = [
  {
    q: 'What are you trying to do?',
    a: 'Get yellow balls (POLLEN) and your colour balls (NECTAR) into things that score: the two bins in the middle, the four towers on the walls, or just your own corner of the floor.',
  },
  {
    q: 'What is the HIVE?',
    a: 'The seesaw in the centre. It holds two bins, one facing up. Shoot enough balls into the bin facing up and the whole thing flips over — that flip is worth 20 points, and it is the biggest single score in the game.',
  },
  {
    q: 'What is a FLOWER?',
    a: 'A tower on the wall. Drop balls in the top; you can take POLLEN back out of the bottom. Put your NECTAR in one and it counts as yours, which makes everything in it worth more.',
  },
  {
    q: 'What is the GARDEN?',
    a: 'Your own area of the floor. Balls left there are worth a point each — the cheapest score, but it always counts.',
  },
  {
    q: 'Where does NECTAR come from?',
    a: 'Five sit in your ALLIANCE AREA at the start. You get one more each time you flip a HIVE. With a minute left, you can bring in all the rest.',
  },
  {
    q: 'How does a match end?',
    a: 'Claim the towers with NECTAR and drive back to your LOADING ZONE. Parking there is 5 points.',
  },
];

export const MATCH_PHASES: { id: string; label: string; seconds: number; note: string }[] = [
  { id: 'auto', label: 'Autonomous', seconds: 30, note: 'Robots run pre-programmed. LEAVE and AUTO PARK are assessed at the end of it.' },
  { id: 'transition', label: 'Transition', seconds: 8, note: 'Between AUTO and TELEOP. Touching the robot or its mechanisms here is not allowed.' },
  { id: 'teleop', label: 'Driver-controlled', seconds: 120, note: 'Drivers take over. With 60 seconds left, all remaining NECTAR may enter play.' },
];

export interface ScoreRow {
  group: string;
  achievement: string;
  auto: number | null;
  teleop: number | null;
}

/** Table 10-2: BIOBUZZ Point Values. */
export const SCORING: ScoreRow[] = [
  { group: 'Robot', achievement: 'LEAVE', auto: 3, teleop: null },
  { group: 'Robot', achievement: 'PARK', auto: 5, teleop: 5 },
  { group: 'HIVE', achievement: 'HIVE TIP', auto: 20, teleop: 20 },
  { group: 'HIVE', achievement: 'POLLEN and/or NECTAR remaining in CELL', auto: null, teleop: 2 },
  { group: 'FLOWER', achievement: 'Bottom NECTAR Bonus', auto: null, teleop: 5 },
  { group: 'FLOWER', achievement: 'POLLEN and/or NECTAR in an owned FLOWER', auto: null, teleop: 2 },
  { group: 'GARDEN', achievement: 'POLLEN and/or NECTAR in GARDEN', auto: null, teleop: 1 },
];

/**
 * Table 10-2 and 10-3: ranking points and the thresholds that earn them.
 *
 * Checked against the manual at version TU14: Regional Championships and every
 * other event share 16 / 4 / 7, and only the FIRST Championship column is still
 * TBA, to be announced in Team Updates. Premier Events set their own, which is
 * why the wording below says "at most events" rather than naming a rule.
 */
export const RANKING_POINTS: { label: string; rp: number; earned: string }[] = [
  { label: 'WIN', rp: 3, earned: 'More match points than your opponent.' },
  { label: 'TIE', rp: 1, earned: 'The same match points as your opponent.' },
  { label: 'SWARM RP', rp: 1, earned: 'Combined LEAVE + PARK points at or above the threshold — 16 points at most events.' },
  { label: 'POLLINATOR 1 RP', rp: 1, earned: 'TIPS at or above the threshold — 4 TIPS at most events.' },
  { label: 'POLLINATOR 2 RP', rp: 1, earned: 'TIPS at or above the threshold — 7 TIPS at most events.' },
];

export interface FieldElement {
  id: string;
  name: string;
  what: string;
  how: string;
  scores: string[];
  /** Manual sections and rules this comes from. */
  refs: string[];
  /**
   * The manual's own figure for this element, lifted from the PDF.
   *
   * FIRST's drawing rather than one of ours: the brief was explicit that an
   * official asset beats a recreation, and a field redrawn by eye is how a
   * team plans an auto route against a field that is not the field.
   */
  image?: string;
  imageAlt?: string;
}

/** The whole field, annotated -- Figure 9-1 in the manual. */
export const FIELD_IMAGE = {
  src: '/biobuzz/field.png',
  alt: 'The BIOBUZZ field with every element labelled: the HIVE structure, four FLOWERS, both GARDENS, LOADING ZONES and ALLIANCE AREAS.',
  caption: 'Figure 9-1 — BIOBUZZ',
} as const;

/** Zones and areas, Figure 9-2. */
export const ZONES_IMAGE = {
  src: '/biobuzz/zones.png',
  alt: 'BIOBUZZ zones and areas.',
  caption: 'Figure 9-2 — BIOBUZZ ZONES and AREAS',
} as const;

/** Sections 9.5 to 9.8, and the scoring criteria in 10.5. */
export const FIELD_ELEMENTS: FieldElement[] = [
  {
    id: 'hive',
    name: 'HIVE',
    what:
      'In the centre of the field. One frame holds a red HIVE and a blue HIVE, each made of two CELLS, one at either end. Each HIVE sits on a pivot and is bi-stable: it holds its position until enough POLLEN or NECTAR are launched into the upward-facing CELL. The underside of each CELL carries a cluster of four distinct AprilTags.',
    how:
      'Launch into the upward-facing CELL. That is the only way a TIP counts — a robot may not disrupt or cause a TIP any other way.',
    scores: ['HIVE TIP — 20 points, in both AUTO and TELEOP', 'POLLEN or NECTAR left in a CELL at the end — 2 points each'],
    refs: ['9.6', '10.5.1', 'G417'],
    image: '/biobuzz/hive.png',
    imageAlt: 'The HIVE structure: a frame holding a red and a blue HIVE, each with two CELLS.',
  },
  {
    id: 'flower',
    name: 'FLOWER',
    what:
      'Four structures attached to the perimeter wall. POLLEN and NECTAR go in the top; POLLEN can be taken out of the bottom. The top opening is about 4 in (10.15 cm) across and sits about 21.5 in (54.6 cm) above the tiles, with a 1.25 in (3.15 cm) backstop to guide elements in.',
    how:
      'Score into the top, retrieve from the Retrieval Opening at the bottom. An alliance claims ownership of a FLOWER by placing NECTAR.',
    scores: ['Bottom NECTAR Bonus — 5 points', 'POLLEN or NECTAR in an owned FLOWER — 2 points each'],
    refs: ['9.7', '10.5.2'],
    image: '/biobuzz/flower.png',
    imageAlt: 'FLOWER details, with the top opening and the retrieval opening at the bottom.',
  },
  {
    id: 'garden',
    name: 'GARDEN',
    what: 'Each alliance has one: the strip of floor, about 23 in (58.4 cm) wide, marked by two pieces of 1 in tape. Counted once everything has come to rest at the end of TELEOP. The manual draws the red one; blue is its mirror image on the opposite side.',
    how: 'Move POLLEN and NECTAR into your GARDEN and leave them there.',
    scores: ['POLLEN or NECTAR in the GARDEN — 1 point each'],
    refs: ['10.5'],
    image: '/biobuzz/garden.png',
    imageAlt: 'The LOADING ZONE and GARDEN.',
  },
  {
    id: 'pollen',
    name: 'POLLEN',
    what: 'Yellow polyethylene balls about 2.8 in (7.1 cm) across, part am-5851_yellow. There are 40 in a full field (20 in a partial one). They are not perfectly spherical and vary in size.',
    how: 'Collect them, launch them into CELLS, place them in FLOWERS or leave them in your GARDEN.',
    scores: ['2 points in a CELL or an owned FLOWER', '1 point in the GARDEN'],
    refs: ['9.8'],
    image: '/biobuzz/pollen.png',
    imageAlt: 'POLLEN: a yellow perforated ball, about 2.8 in across. Part am-5851_yellow.',
  },
  {
    id: 'nectar',
    name: 'NECTAR',
    what: 'Larger balls, about 3.6 in (9.1 cm), in red (am-5852_red) and blue (am-5852_blue). Eight of each colour on a full field.',
    how: 'NECTAR enters play as the match goes on — one per HIVE TIP from the five staged in the ALLIANCE AREA, and all that remain once 60 seconds are left. NECTAR is what claims a FLOWER.',
    scores: ['Bottom NECTAR Bonus — 5 points', '2 points in a CELL or an owned FLOWER', '1 point in the GARDEN'],
    refs: ['9.8', '10.1'],
    image: '/biobuzz/nectar.png',
    imageAlt: 'NECTAR: the larger red and blue balls, about 3.6 in across. Parts am-5852_red and am-5852_blue.',
  },
  {
    id: 'alliance-area',
    name: 'ALLIANCE AREA',
    what: 'Where each alliance stages five NECTAR at the start of the match. One per side, red and blue.',
    how: 'One NECTAR may enter for each HIVE TIP. With 60 seconds left, every remaining NECTAR may enter.',
    scores: [],
    refs: ['9.5', '10.1'],
    image: '/biobuzz/alliance-area.png',
    imageAlt: 'The ALLIANCE AREA, where five NECTAR start the match.',
  },
  {
    id: 'loading-zone',
    name: 'LOADING ZONE',
    what: 'Each alliance has one: about 23 in (58.4 cm) deep and 11 in (27.95 cm) wide, set by the tile seams. The manual draws the red one; blue mirrors it on the opposite side.',
    how: 'Return here at the end — PARK is scored in both AUTO and TELEOP.',
    scores: ['PARK — 5 points in AUTO and 5 in TELEOP'],
    refs: ['9.3', '10.1'],
    image: '/biobuzz/loading-zone.png',
    imageAlt: 'The LOADING ZONE and GARDEN.',
  },
  {
    /**
     * Not a field element, and here anyway.
     *
     * Where a robot is allowed to stand before AUTO starts is the first thing
     * a team has to get right on the day and the only setup question a referee
     * will stop a match over -- and the manual answers it in a rule, eight
     * lettered clauses deep, nowhere near the pictures of the field. The
     * drawing that actually answers it is Figure 11-1, so it sits here with
     * the rest of the field rather than buried in Section 11.
     */
    id: 'start',
    name: 'STARTING POSITION',
    what:
      'Where your robot stands before AUTO begins. Your own half only — columns A, B and C if you are red, D, E and F if you are blue — and it has to be touching the wall round the field. Anywhere along that wall, facing any way you like: the picture shows a dozen legal spots, and none of them is more correct than another.',
    how:
      'Stand the robot against your wall holding exactly 4 POLLEN, folded inside its starting size. Keep it out of the LOADING ZONE, off the FLOWERS, and not hooked on anything. Then leave it alone — once init has finished it must be completely still, and nothing else of yours may be left on the field. Get it wrong and the match simply does not start until you fix it; if it cannot be fixed quickly, the robot is disabled for that match.',
    scores: [],
    refs: ['G304', 'G303', 'R102'],
    image: '/biobuzz/start-positions.png',
    imageAlt: 'Figure 11-1: examples of allowed robot starting positions, red on one side and blue on the other.',
  },
];
