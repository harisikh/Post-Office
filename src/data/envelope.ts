/**
 * WHAT ONE ENVELOPE LOOKS LIKE.
 *
 * Two separate things decide this, and after phase 7 both of them arrive in a
 * single opaque token — the `seed` field of a WallEntry.
 *
 * The first is the palette the author chose — "cream-red-wax", "navy-gold-wax"
 * and so on. That fixes the paper colour and the wax colour. There are only a
 * handful of those, so on its own it would put identical twins on the wall.
 *
 * The second is sixteen hex characters of per-letter randomness. Those set how
 * it leans, how far down it has slipped in its slot, where each of its four
 * flaps folds, how slack its twine hangs, and the exact irregular outline of
 * the wax blob. Two letters sharing a paper colour still differ, and —
 * importantly — an envelope looks the same every single time she visits. It is
 * a physical object, not a dice roll.
 *
 * BRIEF §13: no two envelopes should look identical.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS ONE PACKED TOKEN AND NOT FOUR READABLE FIELDS.
 *
 * Through phase 6 wall.json published `envelope`, `paper` and `handwriting` as
 * names, and the randomness was a hash of the letter's `id`. Phase 7 removed
 * the id from every public file, and a hash OF the id is still a function of
 * the id — recoverable by anyone willing to guess ids and compare, which for
 * "time-birthday-2099" is barely a guess. So the randomness is now a genuinely
 * random value minted by tools/seal.mjs, and the three style names ride along
 * with it as three hex digits.
 *
 * The packing is not a secret and is not pretending to be one: the lists below
 * are right here in the source. It is subtraction. A palette name says nothing
 * about a category, a date or a count, but a row of readable style fields next
 * to every entry is a year's worth of chances for one to accidentally
 * correlate with something that does — and the packed token simply has no room
 * for that to happen in.
 *
 * ---------------------------------------------------------------------------
 * THIS FILE IS THE ONLY PLACE AN ENVELOPE IS DESCRIBED.
 *
 * There are two places that draw one: the small one on the wall, and the
 * hand-sized one she is holding, with a flap that lifts and wax that breaks.
 * They are THE SAME OBJECT at two sizes, not two drawings that resemble each
 * other. If she opens the letter in slot 56 and the wax is a different shape
 * than it was on the wall, or the twine crosses at a different height, the
 * illusion that she picked up a physical thing dies in the first half-second.
 *
 * So every trait lives here and both consumers read it. Detail may be
 * SIMPLIFIED with size — the fibre and the wax highlight are invisible at
 * 40px and are dropped there — but nothing may CONTRADICT. A trait that
 * changes the silhouette, the geometry or the colour belongs in this file and
 * is spent by both.
 */

/* ---------------------------------------------------------------------------
 * THE SEEDED-TRAIT MACHINERY, SHARED WITH THE OTHER THREE OBJECTS.
 *
 * `trait` and `t1` are exported, and src/data/objects.ts — which describes the
 * parcel, the cassette and the disc — is the only thing that imports them.
 *
 * They are shared rather than copied for the reason this whole file exists: a
 * second implementation of "pull trait number 7 out of this seed" would be a
 * second random number generator, and two generators mean an object that looks
 * one way in a pigeonhole and another way in her hand. What is NOT shared is
 * any actual geometry. A parcel is not a wide envelope and a cassette is not a
 * small one; they are different objects that happen to be varied by the same
 * arithmetic, and objects.ts describes them from scratch.
 * ------------------------------------------------------------------------- */

/** FNV-1a. Small, fast, and gives well-mixed bits from a short string. */
function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Pulls trait number `index` out of a seed as a value between min and max.
 * Re-mixing per index keeps the traits independent — otherwise every envelope
 * that leaned left would also be the same width.
 */
export function trait(seed: number, index: number, min: number, max: number): number {
  const mixed = (Math.imul(seed ^ (index * 0x9e3779b9), 2654435761) >>> 0) % 1000;
  return min + (mixed / 1000) * (max - min);
}

/** As above, rounded, for the many places that want one decimal place. */
export function t1(seed: number, index: number, min: number, max: number): string {
  return trait(seed, index, min, max).toFixed(1);
}

/**
 * The numeric seed behind one published style token, for objects that want the
 * randomness but have no use for the palette.
 *
 * A docket has no paper colour and no hand; a cassette's shell is not the
 * envelope's paper. All three still need to be the same object every visit, and
 * this is the half of the token that says so — the sixteen random hex
 * characters minted by tools/seal.mjs, mixed down to one number.
 *
 * It reads `slice(3)` exactly as unpackStyle does, which is what lets an
 * in-transit entry publish "000" followed by its randomness and be unpacked by
 * the same code as everything else. One token format on the wall, one unpacker.
 */
export function seedOf(token: string): number {
  return hashString(token.slice(3));
}

/**
 * Wax is poured, not stamped out. Eight radii, none of them equal.
 *
 * The range is wide on purpose. A narrower spread around 50% averages out to
 * a circle, which is survivable at 14px on the wall and looks like a sticker
 * at hand size — and the hand envelope puts the same blob on screen ten times
 * larger. Pulling the corners further apart gives it a poured edge that still
 * reads as a seal when it is tiny.
 */
function waxOutline(seed: number): string {
  const radii = Array.from({ length: 8 }, (_, i) => `${Math.round(trait(seed, 20 + i, 28, 72))}%`);
  return `${radii.slice(0, 4).join(' ')} / ${radii.slice(4).join(' ')}`;
}

/**
 * WHERE THE SEAL BREAKS.
 *
 * Wax does not shear along a straight line — it is brittle and it cracks, so
 * the break wanders. These two clip paths are complementary halves of the same
 * jagged split: five points down the blob, each nudged off centre by its own
 * seeded amount, walked in one direction for the left half and back up for the
 * right. A given letter always breaks along the same line.
 *
 * The halves overlap by half a percent either side of the split. Butting them
 * exactly on the same coordinate leaves a hairline of background showing
 * through on fractional-pixel screens, which reads as a scratch rather than a
 * crack.
 */
function crackHalves(seed: number): { left: string; right: string } {
  /* Wander around the middle, never so far that one half becomes a sliver. */
  const x = [0, 1, 2, 3, 4].map((i) => trait(seed, 40 + i, 38, 62));
  const ys = [0, 25, 50, 75, 100];

  const walk = (bias: number) => x.map((v, i) => `${(v + bias).toFixed(1)}% ${ys[i]}%`);

  const down = walk(0.5);
  const up = walk(-0.5).slice().reverse();

  return {
    left: `polygon(0% 0%, ${down.join(', ')}, 0% 100%)`,
    right: `polygon(${up.join(', ')}, 100% 0%, 100% 100%)`,
  };
}

/**
 * THE FOUR FOLDED FLAPS, AS CLIP PATHS.
 *
 * These are built here rather than written into the two stylesheets, for the
 * same reason the wax outline is: the wall envelope and the hand envelope have
 * to be cut to exactly the same pattern. Two copies of a polygon in two files
 * is not a shared shape, it is two shapes that currently agree — and the first
 * time one of them is nudged, the envelope she picks up stops being the
 * envelope she reached for.
 *
 * Seen from the back. The order they are stacked in is the order a person
 * folds them: sides first, bottom up over the sides, top down over everything.
 *
 * Every diagonal carries a midpoint nudged off the true line by a fraction of
 * a percent. That is the hand-cut edge — at hand size it is the difference
 * between a crease and a ruled line, and at wall size it costs nothing because
 * it simply falls below a pixel.
 */
function flapClips(seed: number) {
  const flapY = trait(seed, 4, 43, 48);
  const bottomY = trait(seed, 7, 68, 76);
  const apexTop = trait(seed, 10, 46.5, 53.5);
  const apexBottom = trait(seed, 11, 46.5, 53.5);
  const sideL = trait(seed, 8, 19, 26);
  const sideR = 100 - trait(seed, 9, 19, 26);

  /* The midpoint of a crease, pushed off the straight line it would otherwise
   * take. Scissors wander; a clip-path does not unless it is told to. */
  const bow = (ax: number, ay: number, bx: number, by: number, index: number) => {
    const off = trait(seed, index, -0.9, 0.9);
    return `${((ax + bx) / 2 + off).toFixed(2)}% ${((ay + by) / 2).toFixed(2)}%`;
  };

  const p = (x: number, y: number) => `${x.toFixed(2)}% ${y.toFixed(2)}%`;

  return {
    top: `polygon(${p(0, 0)}, ${p(100, 0)}, ${bow(100, 0, apexTop, flapY, 50)}, ${p(apexTop, flapY)}, ${bow(apexTop, flapY, 0, 0, 51)})`,
    bottom: `polygon(${p(0, 100)}, ${bow(0, 100, apexBottom, bottomY, 52)}, ${p(apexBottom, bottomY)}, ${bow(apexBottom, bottomY, 100, 100, 53)}, ${p(100, 100)})`,
    sideL: `polygon(${p(0, 0)}, ${bow(0, 0, sideL, 50, 54)}, ${p(sideL, 50)}, ${bow(sideL, 50, 0, 100, 55)}, ${p(0, 100)})`,
    sideR: `polygon(${p(100, 0)}, ${bow(100, 0, sideR, 50, 56)}, ${p(sideR, 50)}, ${bow(sideR, 50, 100, 100, 57)}, ${p(100, 100)})`,
  };
}

interface EnvelopePalette {
  /** The lit face of the paper — the top flap, closest to the lamp. */
  paper: string;
  /** The back panel, seen between the flaps, furthest from the light. */
  fold: string;
  wax: string;
}

/**
 * THE PAPER PALETTE.
 *
 * Every one of these is aged and warm, none is saturated, and — the constraint
 * that actually drove the numbers — none of them is anywhere near the value of
 * the wood they sit in.
 *
 * The wood ramp tops out at --wood-300 (#855a2e), which is about 35% lightness
 * even where the lamp hits it hardest. Every paper below sits between 64% and
 * 73%. That gap is what makes an envelope read as a pale object inside a dark
 * box rather than as a slightly different brown painted onto the same board.
 * It is also why the Sealed state dims the paper by much less than it used to:
 * push it past about 60% and the paper crosses back down into wood territory
 * and the envelope dissolves into the shelf.
 *
 * There is a ceiling as well as a floor, and it is lower than it looks. The
 * first attempt put these in the 80s, reasoning that further from the wood is
 * safer. On screen they went stark white — the room around them is under 12%
 * lightness, so a sheet in the 80s is not "pale paper in a dim room", it is
 * the brightest thing in the frame by a wide margin, brighter than the lamp's
 * own glow on the counter, and it reads as bond paper under a flash. Aged
 * paper under a 2700K bulb is a muted putty colour. The mid 60s to low 70s is
 * where it stops competing with the light source.
 *
 * The first five keys are the palette proper — ivory, oatmeal, pale grey-blue,
 * kraft, faded rose. The remaining two exist because the manifest already
 * ships letters labelled "forest-green-wax" and "dusty-blue-wax"; rather than
 * quietly rendering a letter as a colour its own data says it is not, they
 * keep their own aged versions of the colour they are named for. New letters
 * should use the five above.
 */
/**
 * THE CANONICAL ORDER, and the half of the contract that lives on this side.
 *
 * `PALETTE_NAMES`, `PAPER_NAMES` and `HAND_NAMES` MUST stay in the same order
 * as PALETTE_CODES, PAPER_CODES and HAND_CODES in tools/build-wall.mjs, which
 * packs what this file unpacks. That script throws on a name it does not
 * recognise, so adding a palette in one place and forgetting the other is a
 * build failure rather than a wall of quietly recoloured envelopes.
 *
 * They are duplicated rather than shared because that is a Node script and
 * this is a TypeScript module compiled for the browser. See the note there.
 */
const PALETTE_NAMES = [
  'cream-red-wax',
  'oatmeal-wax',
  'navy-gold-wax',
  'plain-kraft-wax',
  'rose-wax',
  'forest-green-wax',
  'dusty-blue-wax',
] as const;

const PAPER_NAMES = ['aged-ivory', 'cream-laid', 'foxed-cream'] as const;

const HAND_NAMES = ['upright', 'slanted'] as const;

const PALETTES: Record<string, EnvelopePalette> = {
  /* ivory — the default sheet, warm and slightly foxed */
  'cream-red-wax': { paper: '#cfbf98', fold: '#b6a57f', wax: 'var(--wax-600)' },
  /* oatmeal — a heavier, flecked stock */
  'oatmeal-wax': { paper: '#cbb992', fold: '#b29f78', wax: 'var(--wax-700)' },
  /* pale grey-blue — cold in daylight, but this room has no daylight */
  'navy-gold-wax': { paper: '#a3aaa9', fold: '#8b9291', wax: 'var(--brass-600)' },
  /* kraft — the brownest paper here, and still well clear of the wood */
  'plain-kraft-wax': { paper: '#b8955f', fold: '#9f7f4e', wax: '#4f3217' },
  /* faded rose — barely pink; any more and it reads as a valentine */
  'rose-wax': { paper: '#c9a99a', fold: '#b09083', wax: 'var(--wax-800)' },

  /* --- named for what the existing manifest calls them ----------------- */
  'forest-green-wax': { paper: '#b4b795', fold: '#9b9e7d', wax: 'var(--wax-700)' },
  'dusty-blue-wax': { paper: '#9ea8ae', fold: '#868f95', wax: 'var(--wax-800)' },
};

const FALLBACK = PALETTES['cream-red-wax'];

/**
 * The packaging palette behind a token — the paper, the fold and the wax.
 *
 * Exported for the parcel a bouquet arrives in. BRIEF §5.2 wraps a bouquet
 * "the way a florist wraps them", and the manifest's `envelope` field names
 * that wrapping exactly as it names an envelope's stock: these three fields are
 * the packaging, not the contents (see ManifestEntry). So a parcel's paper is
 * the same aged stock at the same value, and its ribbon takes the palette's wax
 * colour — which is why a bouquet sits in the room's palette without a single
 * new token being invented for it.
 */
export function paletteOf(token: string): { paper: string; fold: string; wax: string } {
  const { palette } = unpackStyle(token);
  return PALETTES[palette] ?? FALLBACK;
}

/** One envelope's style, unpacked from the token wall.json publishes. */
interface EnvelopeStyle {
  /** Palette name, e.g. "cream-red-wax". */
  palette: string;
  /** Letter-paper name, e.g. "aged-ivory". */
  paper: string;
  /** Whether the hand slants. */
  slanted: boolean;
  /** The numeric seed every per-envelope trait is drawn from. */
  seed: number;
}

/**
 * Reads a style token: three hex digits of authored choices, then sixteen hex
 * characters of randomness. See packStyle in tools/build-wall.mjs.
 *
 * Every field falls back rather than throwing. A token from a newer build that
 * names a palette this one has never heard of should render as the default
 * envelope, not as a blank pigeonhole or a thrown error inside a render — she
 * is holding a phone with a stale tab open, and the letter is the point. The
 * three lists are append-only for exactly this reason.
 */
function unpackStyle(token: string): EnvelopeStyle {
  const palette = PALETTE_NAMES[Number.parseInt(token[0] ?? '', 16)] ?? PALETTE_NAMES[0];
  const paper = PAPER_NAMES[Number.parseInt(token[1] ?? '', 16)] ?? PAPER_NAMES[0];
  const hand = HAND_NAMES[Number.parseInt(token[2] ?? '', 16)] ?? HAND_NAMES[0];

  return { palette, paper, slanted: hand === 'slanted', seed: hashString(token.slice(3)) };
}

/**
 * The full set of CSS custom properties describing one envelope. Both the wall
 * envelope and the hand envelope spread this onto their root element and then
 * style themselves entirely from these variables.
 *
 * The colours are handed over raw rather than pre-darkened, because the wall's
 * Sealed state dims them and the hand never does. Lighting belongs to the
 * place the envelope is standing, not to the envelope.
 *
 * GEOMETRY IS IN PERCENTAGES OF THE ENVELOPE'S OWN BOX, never pixels. That is
 * what lets one set of numbers describe a 42px envelope on the wall and a
 * 340px one in her hand without a single value being recomputed — and it is
 * why the two cannot drift apart.
 */
export function envelopeVars(token: string): Record<string, string> {
  const { seed, palette: paletteName } = unpackStyle(token);
  const palette = PALETTES[paletteName] ?? FALLBACK;
  const crack = crackHalves(seed);
  const clip = flapClips(seed);

  /* ------------------------------------------------------------------
   * THE BRASS CLASP, PLACED ON THE FLAP'S OWN CUT EDGE.
   *
   * BRIEF §8.1 asks for "a small brass clasp threaded through the flap", and
   * the word threaded is the whole specification: a clasp that is merely NEAR
   * the flap is a brass ornament stuck to an envelope. It has to straddle the
   * seam where the flap's diagonal crosses the body, because that is the only
   * line on this object that a fastening could actually pass through.
   *
   * So its position is not a free trait. Two of these three numbers are read
   * back out of the fold pattern rather than seeded independently:
   *
   *   claspX   IS seeded — anywhere along the left-hand diagonal
   *   claspY   is solved so the clasp lands exactly ON that diagonal
   *   angle    is the diagonal's own slope, so the clasp lies along the seam
   *
   * Seeding claspY separately would have been simpler and wrong: the flap's
   * apex and depth are themselves seeded, so on a deep-flapped envelope the
   * clasp would float in the middle of the paper and on a shallow one it would
   * hang off the edge. Solving it means every envelope gets its clasp on the
   * seam no matter how that envelope happened to be folded.
   *
   * THE RIGHT-HAND DIAGONAL, NOT THE LEFT.
   *
   * The left was the first choice, on the reasoning that the right side carries
   * the twine's knot. That reasoning was checking the wrong axis. The knot sits
   * at 56-68% ACROSS but at 52-60% DOWN, which is far below the flap's crease —
   * the two were never going to meet. What is actually on the left is the
   * writing: --env-ink-left starts at 15-22% and the block runs to about 60%,
   * which is exactly where a clasp on the left-hand seam lands. On screen it sat
   * on top of the word "you" in "Open when you can't sleep".
   *
   * The upper right of the flap is the one genuinely empty plane on this
   * object: the wax owns the apex, the writing owns the left, the twine owns
   * the middle, and nothing at all owns the corner between the top edge and the
   * right-hand crease.
   * ---------------------------------------------------------------- */
  const flapY = trait(seed, 4, 43, 48);
  const apexTop = trait(seed, 10, 46.5, 53.5);

  /* How far along the seam it sits, as a share of the run from the corner in
   * toward the apex. Kept off both ends: at the corner it would be falling off
   * the edge, at the apex it would be under the seal. */
  const alongSeam = trait(seed, 70, 0.4, 0.56);
  const claspX = 100 - alongSeam * (100 - apexTop);
  const claspY = alongSeam * flapY;

  /*
   * The seam's true angle on screen, in degrees.
   *
   * The /1.4 is not a fudge and not optional. Both coordinates above are
   * percentages, but of different edges — claspX of the width, claspY of the
   * height — and the envelope is 1.4 times wider than it is tall. Taking
   * atan2 of the raw percentages would describe the slope of a square envelope
   * and lay the clasp visibly across the crease rather than along it.
   *
   * Negative because this crease falls away to the LEFT as it goes down, which
   * is a counter-clockwise rotation from horizontal.
   */
  const seamAngle = -(Math.atan2(flapY / 1.4, 100 - apexTop) * 180) / Math.PI;

  return {
    '--env-paper-base': palette.paper,
    '--env-fold-base': palette.fold,
    '--env-wax-base': palette.wax,

    /* Nothing is ever quite straight in a pigeonhole. Kept under 2°. */
    '--env-tilt': `${t1(seed, 1, -1.9, 1.9)}deg`,
    /* How far it has slipped down, or been pushed up, in its slot. */
    '--env-lift': `${t1(seed, 2, -3, 2.5)}%`,
    /*
     * Envelopes come in slightly different sizes. This is the LONG edge as a
     * bare fraction of the space available, deliberately unitless: on the wall
     * it multiplies the height of a pigeonhole, in her hand it multiplies the
     * stage's envelope size, and a percentage could not do both because a
     * percentage width resolves against a width. The same number therefore
     * describes the same envelope in both places.
     *
     * Kept well short of full. A letter stands in a pigeonhole with dark air
     * around it, and that air is what lets the depth of the box read — an
     * envelope touching all four sides of its slot has been wedged in, not
     * placed there.
     */
    '--env-width': t1(seed, 3, 0.66, 0.76),

    /* ------------------------------------------------------------------
     * THE FOUR FLAPS.
     *
     * Seen from the back, which is the side an unopened envelope shows: two
     * side flaps folded in, the bottom flap folded up over them, and the top
     * flap folded down over everything. The diagonal creases where those meet
     * are what make the shape read as an envelope in a fifth of a second, so
     * every one of them is a boundary between two differently-lit planes.
     * ---------------------------------------------------------------- */

    /*
     * How far down the face the top flap's apex reaches. Also the hinge length
     * when the flap swings open at hand size, and where the seal sits.
     */
    '--env-flap': `${t1(seed, 4, 43, 48)}%`,
    /* Where along the top edge the apex actually landed. Folded by a person,
     * so never quite the centre line. */
    '--env-apex-top': `${t1(seed, 10, 46.5, 53.5)}%`,

    /* The cut patterns themselves. Both sizes are cut from these. */
    '--env-clip-flap': clip.top,
    '--env-clip-bottom': clip.bottom,
    '--env-clip-side-l': clip.sideL,
    '--env-clip-side-r': clip.sideR,

    /* ------------------------------------------------------------------
     * THE TWINE.
     * ---------------------------------------------------------------- */

    /* Where the wrap crosses the face, measured down from the top edge. */
    '--env-twine-y': `${t1(seed, 12, 52, 60)}%`,
    /* How much it sags between the two edges it disappears behind. Expressed
     * as a share of the envelope's height so it slackens with size. */
    '--env-twine-sag': `${t1(seed, 13, 2.4, 4.6)}%`,
    /* Where along the wrap the knot ended up. */
    '--env-twine-knot': `${t1(seed, 14, 56, 68)}%`,

    /*
     * THE SAME KNOT, UNDER THE NAME EVERY WRAP IN THE PROJECT PUBLISHES.
     *
     * A bouquet's ribbon, a sleeve's band and this envelope's twine are three
     * different fastenings that are all untied by one gesture on one invisible
     * handle (see OpeningSequence.tsx). What differs between them is only where
     * on the object that handle has to sit — so each wrap answers for itself
     * under a shared name, rather than the hand carrying a table of four
     * answers that has to be extended every time a fifth kind of mail arrives.
     *
     * These two are not new geometry. They are the twine's existing knot,
     * spelled the way the other wraps spell theirs: the vertical one lands on
     * the string near the bottom of its bow, which is where the knot is.
     */
    '--tie-x': `${t1(seed, 14, 56, 68)}%`,
    '--tie-y': `calc(${t1(seed, 12, 52, 60)}% + ${t1(seed, 13, 2.4, 4.6)}% * 0.8)`,

    /* ------------------------------------------------------------------
     * THE BRASS CLASP — protected envelopes only (BRIEF §8.1).
     *
     * Drawn from these variables at both sizes, exactly like the wax and the
     * twine, so the clasp she can see from across the room is the same clasp
     * she is holding when the stamp-wheel comes down on it. The geometry is
     * solved above; what is below is only its measurements.
     * ---------------------------------------------------------------- */

    '--env-clasp-x': `${claspX.toFixed(1)}%`,
    '--env-clasp-y': `${claspY.toFixed(1)}%`,
    '--env-clasp-angle': `${seamAngle.toFixed(1)}deg`,

    /*
     * How big the plate is, as a share of the envelope's WIDTH — the same
     * convention the wax uses, and for the same reason. A clasp is a stamped
     * brass fitting a few millimetres across; it is that size on the wall and
     * that size in her hand, and scaling it up to suit the bigger envelope
     * would produce a padlock.
     */
    '--env-clasp-size': `${t1(seed, 71, 8.5, 10.5)}%`,

    /*
     * The tongue's own lie. Small: this is a stamped part sitting in a punched
     * slot, so it has a little play in it and no more.
     */
    '--env-clasp-skew': `${t1(seed, 72, -7, 7)}deg`,

    /*
     * How far the tongue swings up when the word is right and it lets go.
     *
     * Seeded because BRIEF §13 puts variation on every fitting, and because the
     * release is the one moment this object performs — five protected letters
     * whose clasps all fly open through the identical arc would read as the
     * same animation played five times, which is what it would be.
     */
    '--env-clasp-swing': `${t1(seed, 73, 58, 84)}deg`,

    /* ------------------------------------------------------------------
     * THE WAX.
     * ---------------------------------------------------------------- */

    '--env-wax-size': `${t1(seed, 5, 15, 19)}%`,
    '--env-wax-offset': `${t1(seed, 6, -4, 4)}%`,
    '--env-wax-outline': waxOutline(seed),
    /* The dribble that ran before it set. Some seals have almost none. */
    '--env-wax-drip': `${t1(seed, 15, 14, 34)}%`,
    '--env-wax-drip-x': `${t1(seed, 16, -22, 22)}%`,
    /* Which way the stamp was facing when it was pressed in. */
    '--env-wax-press': `${t1(seed, 17, -28, 28)}deg`,

    /*
     * Where the wax gives way when the thread comes off, and how the two
     * halves fall apart — seeded, so a given letter's seal always breaks along
     * the same line. BRIEF §13 lists "wax seal break pattern" as one of the
     * things that must vary between letters.
     */
    '--env-crack-left': crack.left,
    '--env-crack-right': crack.right,
    '--env-crack-angle': `${t1(seed, 30, -24, 24)}deg`,
    '--env-crack-drop': `${t1(seed, 31, 4, 11)}px`,
    '--env-crack-spin': `${t1(seed, 32, 8, 26)}deg`,

    /* ------------------------------------------------------------------
     * THE WRITING ON THE FACE — Heart Letters only (BRIEF §5.2).
     *
     * "Open when you can't sleep" is not an address. It is an instruction
     * written on the outside of an envelope by a person, and it goes where a
     * person would write it: on the face she is looking at, in the clear band
     * above the seal.
     *
     * That band is not chosen for looks. The wax sits at the flap's apex,
     * around 43-48% down, and is up to 19% across; the twine crosses at 52-60%
     * with its sag below that. So everything from roughly 35% downward is
     * occupied by hardware. What is left is the top flap itself — one flat,
     * unbroken, well-lit plane, which is also the piece of paper nearest the
     * lamp. Writing sits there or it sits on top of a knot.
     *
     * THE ANGLE AND THE POSITION ARE SEEDED, and that is doing more work than
     * it looks. Five Heart Letters with their lines set at the same size, the
     * same place and the same angle would be a list wearing a paper costume —
     * the eye reads repetition as tabulation no matter what the texture is.
     * Nudged apart, they read as five things written by hand on five different
     * days, which is what they are.
     * ---------------------------------------------------------------- */

    /* Where the block starts, down the face and across it. */
    '--env-ink-top': `${t1(seed, 60, 5, 9)}%`,
    '--env-ink-left': `${t1(seed, 61, 15, 22)}%`,
    /*
     * How wide she let the line run before wrapping it.
     *
     * NARROW, AND THE NUMBER IS NOT A LOOK — IT IS SET BY THE GLASS.
     *
     * The lens is about 140px across and the envelope behind it is about
     * 294px, so a block of writing wider than roughly 40% of the paper cannot
     * be seen end to end through the glass: the first and last words sit
     * outside the rim, and she reads "…hen you can't sle…". A line she has to
     * pan across to finish is not a line she can read.
     *
     * So the writing wraps to two shortish lines instead of running to one
     * long one — which is also what people actually do on an envelope, because
     * the right-hand end is where the stamp goes.
     *
     * If the lens ever changes size, this changes with it. The two are one
     * measurement wearing two names; see .field in ReadingGlass.module.css.
     */
    '--env-ink-width': `${t1(seed, 62, 34, 40)}%`,
    /*
     * The whole block's lean. Small: past a couple of degrees it stops reading
     * as a hand that was not using a ruler and starts reading as a rotated box.
     */
    '--env-ink-angle': `${t1(seed, 63, -2.4, 2.4)}deg`,
    /*
     * How hard the nib was pressed. Aged ink on aged paper is never uniformly
     * black, and two letters written months apart were not written with the
     * same pen at the same speed.
     */
    '--env-ink-alpha': t1(seed, 64, 0.72, 0.92),

    /* ------------------------------------------------------------------
     * THE HINT — its own place on the paper, not a second line under the first.
     *
     * It used to be set immediately below the situation line, on the flap, at a
     * slightly smaller size. That was tidy and it did not work, and the reason
     * is arithmetic rather than taste.
     *
     * The flap is the only clear plane on the face, and it is about 45% of the
     * envelope deep. Above the seal there is room for roughly three short lines
     * of writing. The situation line already spends all three — "For the day we
     * talk about the future" is thirty-seven characters in a column kept narrow
     * so the reading glass can see it end to end. Putting a thirty-five
     * character hint under that either runs it into the wax at 45% or shrinks
     * it until it is texture rather than writing, and in her hand at 154px tall
     * it was 9px of script face. That is the screenshot: a hint that is
     * technically rendered and cannot be read by anybody.
     *
     * So it moves to the band the object has actually got spare: below the
     * twine's sag (which bottoms out around 65%) and across the bottom flap,
     * which is one unbroken plane all the way to the bottom edge. That band is
     * full width, so the hint can be set nearly twice as wide and half again as
     * large and still finish well clear of the paper's edge.
     *
     * It is ALSO where a person would write it. The situation line is an
     * instruction to the reader and it goes at the top like a salutation; the
     * hint is a note about the fastening, and it belongs down beside the
     * fastening rather than tucked under a sentence it has nothing to do with.
     *
     * These four are spent identically by Envelope.module.css and
     * OpeningSequence.module.css. The hint is one piece of writing on one
     * envelope, and it is in the same place on the wall as it is in her hand.
     * ---------------------------------------------------------------- */

    /* ------------------------------------------------------------------
     * THE BAND IS NARROWER THAN THE NOTE ABOVE ASSUMED, AND THESE THREE
     * NUMBERS ARE NOW SOLVED AGAINST IT RATHER THAN CHOSEN.
     *
     * The note above says a thirty-five character hint "lands in two
     * comfortable lines, finishing well clear of the paper's edge". Measured on
     * a 390px phone, none of that was true. The three published hints are 40,
     * 40 and 49 characters, and in a column of 48-55% they set as THREE lines
     * of 19.8px — 41% of the envelope's height. Starting at 66-71%, the block
     * therefore ended between 106% and 112%: the third line was not merely
     * clipped by the machine, it was rendered off the bottom of the paper
     * entirely, on the wall as well as in her hand.
     *
     * The stamp-wheel is what made it visible rather than what caused it. Its
     * bed laps 8px over the envelope's lower edge to hold it in a jaw
     * (StampWheel.module.css), so with the machine up the writing disappears
     * 8px sooner — which is exactly the "second line clipped along the bottoms"
     * this was reported as.
     *
     * WHAT THE PAPER ACTUALLY HAS SPARE, measured at the clasp:
     *
     *   the twine's knot bottoms out at   63.7%   (not the ~65% guessed above)
     *   the machine's bed laps over from  94.8%
     *   ------------------------------------------------------------
     *   clean band                        31.1% of the envelope's height
     *
     * Two lines at 10cqh, plus the few pixels the rotation below adds to the
     * block's box, come to about 29.3%. So the hint fits the band with roughly
     * 1.8% to spare, and only if it is genuinely two lines.
     *
     * Hence the width. It is no longer "a little over half" — at 48-55% these
     * hints are three lines and nothing else about the layout can absorb that.
     * 76-84% is the narrowest column that sets all three of them in two, which
     * is what the note above intended all along and what the band has room for.
     *
     * The cost is on the wall, and it is the trade that note already chose:
     * the reading glass sees rather less of a wider block at once. That was
     * acceptable when the hint was 55% wide and it is the same argument here —
     * the hint's job is at the clasp, in her hand, where the whole envelope is
     * in front of her and the glass is not involved at all. A hint she can pan
     * across on the wall but cannot read while she is spelling the word out is
     * legible at precisely the moment she does not need it.
     *
     * AND THE SLOPE HAD TO COME DOWN WITH THE WIDTH, WHICH IS ONE DECISION AND
     * NOT TWO.
     *
     * A rotated block's box is taller than its text by about (width x sin
     * angle), because the far end of every line hangs below the near end. At
     * 50% wide and 1.8 degrees that was worth about 2.2% of the envelope and
     * nobody had to think about it. At 80% wide it is 3.5% — the widening paid
     * for itself in lines and then took a third of the winnings back in slope.
     *
     * So the angle is halved. It is the same amount of hand-written wander per
     * inch of writing; it only looks like less because there is now half again
     * as much writing for it to wander across. Measured at 320px, which is the
     * harshest case because the envelope is smallest there, this is what buys
     * the last line its clearance over the bed on all three hints rather than
     * leaving one of them a pixel under.
     *
     * `top` has also lost most of its seeded range: with 31.1% of band and a
     * 27.8% block there are barely three points of slack, and spending them on
     * variation would put the last line back under the bed on whichever
     * envelopes drew the high end. If any of the five numbers above moves — the
     * hint's size, its line-height, its width, the twine's sag, or the bed's
     * lap — this range has to be re-solved, not nudged.
     * ---------------------------------------------------------------- */
    '--env-hint-top': `${t1(seed, 80, 63.4, 64.6)}%`,
    '--env-hint-left': `${t1(seed, 81, 8, 12)}%`,
    '--env-hint-width': `${t1(seed, 82, 76, 84)}%`,
    '--env-hint-angle': `${t1(seed, 83, -0.9, 0.9)}deg`,
  };
}

/**
 * The paper the letter itself is written on. Separate from the envelope: a
 * kraft envelope can hold ivory paper.
 */
const PAPERS: Record<string, string> = {
  'aged-ivory': 'var(--letter-ivory)',
  'cream-laid': 'var(--letter-cream)',
  'foxed-cream': 'var(--letter-foxed)',
};

/**
 * The page inside the envelope: its paper colour and the slant of the hand it
 * was written in, from the same token the envelope itself is drawn from.
 *
 * It lives in this file rather than in Letter.tsx for the reason the whole file
 * exists — the sheet she unfolds came out of that envelope, and the two are one
 * object. It is also the only remaining reason a component would need to know
 * how a style token is laid out, and now none of them do.
 */
export function letterVars(token: string): Record<string, string> {
  const { paper, slanted } = unpackStyle(token);

  return {
    '--letter-paper': PAPERS[paper] ?? PAPERS['aged-ivory'],
    '--letter-slant': slanted ? 'var(--hand-slanted)' : 'var(--hand-upright)',
  };
}
