/**
 * THE OTHER THREE OBJECTS ON THE WALL — the parcel, the cassette, the disc.
 *
 * src/data/envelope.ts describes an envelope and says, at length, why it is the
 * only place an envelope is described. This file is the same promise for the
 * three things that are not envelopes, on the same terms: every trait that
 * decides a silhouette, a colour or a piece of geometry lives here, and every
 * place that draws one of these objects reads it from here.
 *
 * There are up to four such places per object — the small one standing in a
 * pigeonhole, the same one enlarged under the reading glass, the hand-sized one
 * she is holding, and the one lying in the archive drawer. They are ONE OBJECT
 * AT FOUR SIZES. Detail may be simplified as it shrinks; nothing may contradict.
 *
 * ---------------------------------------------------------------------------
 * THE PROBLEM THIS FILE IS ACTUALLY SOLVING, WHICH IS NOT DECORATION.
 *
 * A pigeonhole on an iPhone is about 47px across and 67px tall. Inside it there
 * is no room for a label, an icon or a badge, and BRIEF §4 forbids all three in
 * any case — the wall has to read as a sorting frame, not as a file browser
 * with a wood-grain background. So the ONLY thing available to say "this one is
 * a tape and that one is flowers" is SILHOUETTE, at forty-odd pixels, in a dark
 * box, under one warm lamp.
 *
 * The four are therefore built to be different shapes before they are different
 * anything else:
 *
 *   letter    a TALL PALE RECTANGLE, 1.4:1, stood on its short edge. One flat
 *             unbroken plane of paper. (src/data/envelope.ts.)
 *   bouquet   a SHORT WIDE CONE with a broken, organic top edge — the only
 *             silhouette on the wall that is not a rectangle at all. The flower
 *             heads breaking the outline are the whole tell, and they are why
 *             this is a parcel rather than a larger envelope: flowers inside a
 *             flat envelope would have been a picture of flowers.
 *   tape      a SMALL DARK LANDSCAPE SLAB with TWO PALE CIRCLES in it. Dark
 *             where everything else on this wall is pale, wider than it is
 *             tall where the letter is the reverse, and the two hub windows are
 *             legible as two dots long after they stop being legible as hubs.
 *   disc      a PALE SQUARE with ONE CIRCLE in it. Square is the shape no other
 *             piece of mail here is, and the disc showing through the sleeve's
 *             window catches the lamp in a way paper never does.
 *
 * Tall pale rectangle, fringed cone, dark two-eyed slab, pale square with a
 * circle. Those four are distinguishable at a glance, in the dark, on a phone,
 * with no writing on any of them — which is the requirement.
 *
 * ---------------------------------------------------------------------------
 * VARIATION IS SEEDED, EXACTLY AS THE ENVELOPE'S IS.
 *
 * BRIEF §14: no two pieces of mail should look identical. Every trait below is
 * drawn from the same sixteen hex characters of per-item randomness that
 * tools/seal.mjs mints, through the same `trait` function the envelope uses —
 * shared rather than reimplemented, because two random number generators would
 * mean an object that looks one way on the wall and another in her hand.
 *
 * The consequence that matters is not that they differ from each other. It is
 * that each one is THE SAME every single time she visits. These are physical
 * objects sitting in boxes, not dice rolled on load.
 *
 * ---------------------------------------------------------------------------
 * GEOMETRY IS IN PERCENTAGES OF THE OBJECT'S OWN BOX. NEVER PIXELS.
 *
 * The same rule, and the same reason, as the envelope: one set of numbers has
 * to describe a 34px cassette in a pigeonhole and a 300px one in her hand
 * without a single value being recomputed. A pixel here would be a pixel that
 * is right at one size and wrong at the other three.
 */

import { paletteOf, seedOf, t1, trait } from './envelope';

/* ===========================================================================
 * THE PARCEL — flowers, wrapped and tied (BRIEF §5.2).
 *
 * A florist's wrap, not a box: a sheet of paper gathered around the stems and
 * tied, so it is wide at the top where the blooms sit and pinched at the bottom
 * where her hand would be. That taper is the shape, and it is also why the
 * object reads as *containing* something rather than as being a package.
 * ========================================================================= */

/** One flower head, above the paper. */
export interface Bloom {
  /** Across the parcel, as a percentage of its width. */
  x: string;
  /** Down from the top of the parcel's box, as a percentage of its height. */
  y: string;
  /** Across, as a percentage of the parcel's width. Heads are round. */
  size: string;
  /** Which bloom colour token this one takes. */
  colour: string;
  /** How it sits on its stem. */
  angle: string;
  /**
   * True for the flatter, many-petalled heads and false for the tight round
   * buds. Two shapes rather than one, because a real bunch is not one flower
   * repeated — and because a cluster of identical circles reads as a pattern,
   * which is the one thing that would make this look drawn rather than picked.
   */
  open: boolean;
}

/** One leaf or sprig of foliage, behind the blooms. */
export interface Sprig {
  x: string;
  y: string;
  length: string;
  angle: string;
}

/**
 * THE BLOOM PALETTE, as token names.
 *
 * Every one of these is a dried or dusk-lit flower rather than a fresh one, and
 * the constraint that set them is the same one that set the envelope papers:
 * this room is under 12% lightness and lit by a 2700K bulb. A saturated flower
 * in here would be the brightest, loudest thing in the frame by a wide margin
 * and would read as a sticker on a photograph of a post office.
 *
 * They are defined in src/styles/tokens.css. Components never hold a colour.
 */
const BLOOMS = [
  'var(--bloom-rose)',
  'var(--bloom-ochre)',
  'var(--bloom-cream)',
  'var(--bloom-lilac)',
  'var(--bloom-rust)',
] as const;

export interface ParcelStyle {
  vars: Record<string, string>;
  blooms: Bloom[];
  sprigs: Sprig[];
}

/**
 * One wrapped bouquet: the paper, the ribbon, and what is standing in it.
 *
 * The bunch is built as a list rather than as more custom properties because
 * its SIZE varies — five heads or eight — and a variable cannot be absent. A
 * fixed set of eight slots with three of them blanked would put three
 * zero-sized elements in every pigeonhole holding flowers, which is both a lie
 * about the object and three nodes of nothing on a wall that pays for its DOM
 * 120 times over.
 */
export function parcelStyle(token: string): ParcelStyle {
  const seed = seedOf(token);
  const palette = paletteOf(token);

  /*
   * Pulled out as numbers rather than spent straight into strings, because
   * three of them are needed twice: once to place the paper and the ribbon, and
   * once to solve where the tie ends up in the whole parcel's coordinates. Two
   * calls to `trait` with the same index would give the same answer, but
   * re-deriving a value is how two expressions start disagreeing the first time
   * one of them is nudged.
   */
  const paperHeight = trait(seed, 2, 0.42, 0.5);
  const ribbonY = trait(seed, 6, 46, 60);
  const bowX = trait(seed, 8, 38, 62);

  /*
   * FIVE TO EIGHT HEADS. Fewer than five stops reading as a bouquet and starts
   * reading as a single stem in paper; more than eight is a hedge, and at 47px
   * they merge into one lump with no gaps of dark between them — and those gaps
   * are what make the top edge read as broken rather than as a solid dome.
   */
  const bloomCount = Math.round(trait(seed, 100, 5, 8));

  const blooms: Bloom[] = Array.from({ length: bloomCount }, (_, i) => {
    /*
     * Spread across the mouth of the cone with a seeded nudge, rather than at
     * seeded random positions. Purely random x would cluster and leave holes —
     * on a bunch of six that reads as three flowers and a gap, which is not a
     * bouquet, it is a bouquet missing some flowers. Real ones are gathered:
     * evenly spaced because a hand held them that way, then knocked about a bit.
     */
    const across = bloomCount === 1 ? 0.5 : i / (bloomCount - 1);
    const x = 12 + across * 76 + trait(seed, 110 + i, -7, 7);

    /*
     * HOW FAR DOWN THE BUNCH THE HEAD SITS — and the numbers start well down
     * it rather than at the top, which is the fix for the first version of
     * this object.
     *
     * That version put the heads at 3-16% of the bunch and left the stems to
     * cover the rest. On screen the flowers floated in a band of dark with a
     * cone of paper below them and nothing joining the two: it read as beads
     * on a string above a bucket. The gap was arithmetic — the bunch is the
     * whole space above the paper, so "near the top of it" is a long way from
     * the paper's mouth at 47px.
     *
     * Heads belong just above where they are gathered. Sitting them at 34-53%
     * of the bunch puts them within a few pixels of the paper, and the stems
     * below close the rest.
     *
     * The dome survives: heads at the EDGES of the bunch sit lower than the
     * ones in the middle, because stems of the same length gathered in one
     * fist splay outward and downward. Without it the tops line up and the
     * bouquet reads as a hedge trimmed flat.
     */
    const fromCentre = Math.abs(across - 0.5) * 2;
    const y = 34 + fromCentre * 14 + trait(seed, 120 + i, -4, 5);

    return {
      x: `${x.toFixed(1)}%`,
      y: `${y.toFixed(1)}%`,
      /*
       * Smaller than the first version's 15-23%, and the reason is what a head
       * looks like at HAND size rather than on the wall. At 47px a large flat
       * disc is a flower; at 190px it is a flat disc, and six of them are a
       * child's drawing of a bouquet. Bringing them down leaves room for more
       * dark between the heads, which is where the depth in a real bunch is.
       */
      size: `${t1(seed, 130 + i, 11, 17)}%`,
      colour: BLOOMS[Math.floor(trait(seed, 140 + i, 0, BLOOMS.length)) % BLOOMS.length],
      angle: `${t1(seed, 150 + i, -34, 34)}deg`,
      open: trait(seed, 160 + i, 0, 1) > 0.42,
    };
  });

  /*
   * Foliage, and deliberately not much of it. Two or three sprigs read as the
   * greenery a florist tucks in; more than that and the paper is holding a
   * shrub. They sit behind the heads and reach further out sideways, which is
   * what gives the silhouette its untidy edges.
   */
  const sprigCount = Math.round(trait(seed, 170, 2, 3));
  const sprigs: Sprig[] = Array.from({ length: sprigCount }, (_, i) => ({
    x: `${t1(seed, 180 + i, 8, 88)}%`,
    /* Just above the heads, so the foliage shows past them at the edges — that
     * is where the silhouette gets its untidiness from. */
    y: `${t1(seed, 190 + i, 20, 34)}%`,
    length: `${t1(seed, 200 + i, 26, 42)}%`,
    angle: `${t1(seed, 210 + i, -62, 62)}deg`,
  }));

  return {
    blooms,
    sprigs,
    vars: {
      /* The wrapping is the packaging palette — see paletteOf in envelope.ts. */
      '--par-paper': palette.paper,
      '--par-fold': palette.fold,
      '--par-ribbon': palette.wax,

      /*
       * HOW BIG IT IS IN ITS BOX, and why it is wider and shorter than an
       * envelope rather than the same size.
       *
       * The envelope's long edge runs to 0.66–0.76 of the pigeonhole's HEIGHT,
       * standing on end. This one is measured across instead, because the
       * difference in proportion is the entire tell at 47px: a bouquet that
       * happened to occupy the same footprint as an envelope would be an
       * envelope with something drawn on it. Wide and low, and it never reaches
       * as high as the letters do.
       */
      '--par-width': t1(seed, 1, 0.6, 0.72),
      /* The paper cone's own height, as a share of the box. The blooms stand
       * above this, which is what takes the whole object to about 0.8. */
      '--par-height': paperHeight.toFixed(3),

      /* Nothing stands quite straight in a box. Wider than the envelope's
       * range: a cone resting on a point is less settled than a flat edge. */
      '--par-tilt': `${t1(seed, 3, -3.4, 3.4)}deg`,
      '--par-lift': `${t1(seed, 4, -2, 3)}%`,

      /*
       * The pinch. How narrow the bottom of the cone is relative to its mouth,
       * as a percentage inset on each side — this is what makes it a wrap
       * gathered in a fist rather than a bag.
       */
      '--par-taper': `${t1(seed, 5, 26, 34)}%`,

      /* Where the ribbon is tied, down the cone, and how wide the bow sits. */
      '--par-ribbon-y': `${ribbonY.toFixed(1)}%`,
      /*
       * A percentage of the PAPER's height, not the whole parcel's, because the
       * ribbon is drawn inside the paper so that the paper's clip cuts it. The
       * paper is roughly half the parcel, so these numbers are about double
       * what they would be measured against the whole object.
       */
      '--par-ribbon-w': `${t1(seed, 7, 13, 18)}%`,
      '--par-bow-x': `${bowX.toFixed(1)}%`,
      '--par-bow-size': `${t1(seed, 9, 15, 22)}%`,

      /*
       * WHERE THE TIE IS, IN THE WHOLE WRAP'S OWN COORDINATES.
       *
       * Every wrap in this project publishes these two, and they are the only
       * thing the opening sequence needs to know about any of them. Untying a
       * bouquet's ribbon and untying a sleeve's band are the same gesture on the
       * same invisible handle; what differs is where on the object that handle
       * has to sit, and each wrap answers for itself rather than the hand
       * carrying a table of four answers.
       *
       * The vertical one is solved rather than seeded. The ribbon is placed as
       * a percentage of the PAPER, and the paper is only the lower part of the
       * parcel — the blooms stand above it — so the ribbon's position in the
       * whole object is the paper's offset plus its own position scaled into it.
       * Seeding it separately would have been simpler and would have put the
       * handle in the air above short wraps and below the paper on tall ones.
       */
      '--tie-x': `${bowX.toFixed(1)}%`,
      '--tie-y': `${((1 - paperHeight) * 100 + ribbonY * paperHeight).toFixed(1)}%`,

      /*
       * THE CREASES IN THE WRAP.
       *
       * Paper gathered at one point radiates folds from it, and those folds are
       * most of why a flat trapezoid reads as wrapped paper. Three of them, each
       * leaning its own way, drawn as hairlines in the hand version only — at
       * 47px they fall below a pixel and are dropped.
       */
      '--par-crease-a': `${t1(seed, 10, -19, -6)}deg`,
      '--par-crease-b': `${t1(seed, 11, -5, 5)}deg`,
      '--par-crease-c': `${t1(seed, 12, 6, 19)}deg`,

      /* The paper's own top edge is cut, not straight — a florist tears it. */
      '--par-mouth': `${t1(seed, 13, 2, 6)}%`,
    },
  };
}

/* ===========================================================================
 * THE CASSETTE.
 *
 * A real compact cassette is 100mm by 64mm, which is 1.56:1 — and holding that
 * ratio exactly is what makes it read as a cassette rather than as a small dark
 * envelope. Everything below is measured off a real one.
 * ========================================================================= */

/**
 * THE SHELL COLOURS.
 *
 * Cassette shells were smoked grey, black, or an off-white; under a tungsten
 * bulb all three go warm. These are dark enough to be plainly the darkest
 * OBJECT on a wall of pale paper — which is the tell — without going to black,
 * which nothing in this room is (see tokens.css §1).
 */
const SHELLS = ['var(--shell-smoke)', 'var(--shell-char)', 'var(--shell-umber)'] as const;

export function cassetteVars(token: string): Record<string, string> {
  const seed = seedOf(token);

  return {
    '--tape-shell': SHELLS[Math.floor(trait(seed, 20, 0, SHELLS.length)) % SHELLS.length],

    /*
     * Smaller in its box than any other item here, and that is not a
     * space-saving — it is the size a cassette is. An envelope is 220mm across
     * and a cassette is 100mm, so a cassette that filled its pigeonhole the way
     * an envelope does would be a cassette the size of a piece of mail, and the
     * whole wall would lose its sense of scale at once.
     */
    '--tape-width': t1(seed, 21, 0.62, 0.72),

    /* Lying in a box, knocked slightly out of square. A flat object that has
     * been dropped in sits more askew than one standing on edge. */
    '--tape-tilt': `${t1(seed, 22, -4.5, 4.5)}deg`,
    '--tape-lift': `${t1(seed, 23, -4, 4)}%`,
    '--tape-shift': `${t1(seed, 24, -3, 3)}%`,

    /*
     * THE LABEL — the paper strip across the top of the shell, and the thing
     * BRIEF §5.3 actually cares about: "It has a handwritten label — that label
     * is where a title or a date goes."
     *
     * It stops short of the shell's edges on all sides, because a cassette
     * label is a sticker applied by hand and never quite lands square. The
     * bottom edge is well clear of the hub windows: a label over the windows
     * would cover the two circles that are doing all the work at 40px.
     */
    '--tape-label-top': `${t1(seed, 25, 7, 11)}%`,
    '--tape-label-inset': `${t1(seed, 26, 5, 8)}%`,
    '--tape-label-height': `${t1(seed, 27, 40, 47)}%`,
    '--tape-label-skew': `${t1(seed, 28, -1.6, 1.6)}deg`,
    '--tape-label-paper': `var(--letter-${['ivory', 'cream', 'foxed'][Math.floor(trait(seed, 29, 0, 3)) % 3]})`,

    /* The hand that wrote on it, and how hard the pen was pressed. Same
     * treatment as the ink on an envelope, because it is the same person. */
    '--tape-ink-angle': `${t1(seed, 30, -2.2, 2.2)}deg`,
    '--tape-ink-alpha': t1(seed, 31, 0.74, 0.94),

    /*
     * THE TWO HUB WINDOWS.
     *
     * Their positions are NOT seeded, and that is deliberate in a file whose
     * whole job is variation. A cassette's hubs are where the transport's
     * spindles are; they are in the same place on every cassette ever made, and
     * moving them would not read as "a different tape", it would read as a
     * drawing of a tape by someone who had not held one. What varies is how
     * much tape is wound on each side — which is the thing that genuinely
     * differs between two cassettes, and says something true: this one has been
     * played, and stopped partway.
     */
    '--tape-hub-y': '68%',
    '--tape-hub-size': '19%',
    '--tape-hub-gap': '21%',
    /* How full each spool is. Left plus right is roughly constant, because the
     * tape has to be somewhere. */
    '--tape-spool-l': `${t1(seed, 32, 34, 78)}%`,
    '--tape-spool-r': `${t1(seed, 33, 34, 78)}%`,

    /* A scuff on the shell, from a year in a drawer. Seeded position only —
     * every cassette has one somewhere. */
    '--tape-scuff-x': `${t1(seed, 34, 12, 84)}%`,
    '--tape-scuff-y': `${t1(seed, 35, 60, 88)}%`,
    '--tape-scuff-w': `${t1(seed, 36, 6, 15)}%`,

    /*
     * THE TIE, across the sleeve's mouth. See the note on --tie-x in
     * parcelStyle: every wrap publishes these two under the same names, and
     * they are the whole of what the opening sequence has to know about it.
     *
     * A SLEEVE IS CLOSED WITH A BAND, NOT WITH WAX, and that is a decision
     * rather than an omission. BRIEF §11 step 6 breaks a wax seal, and that
     * step belongs to the envelope it describes — wax is poured onto a flap, and
     * a sleeve has no flap. A paper band around a sleeve is what actually holds
     * one shut, it is the same single untying gesture, and it means the object
     * she takes out is not carrying a fitting that has nothing to fasten.
     */
    '--tie-x': `${t1(seed, 37, 38, 62)}%`,
    /* Across the sleeve, which starts at 74% down the cassette's box. */
    '--tie-y': `${t1(seed, 38, 84, 94)}%`,
    '--tie-w': `${t1(seed, 39, 7, 10)}%`,
  };
}

/* ===========================================================================
 * THE DISC, IN ITS PAPER SLEEVE.
 *
 * Square, because a sleeve is square and because square is the one shape no
 * other piece of mail on this wall is. The disc inside shows through the
 * sleeve's window, and it is the only thing in the whole room that is
 * REFLECTIVE — paper, wood, wax, twine and brass all sit dull under this lamp,
 * and a disc throws a hard bright arc back at it.
 * ========================================================================= */

export function discVars(token: string): Record<string, string> {
  const seed = seedOf(token);
  const palette = paletteOf(token);

  return {
    '--disc-sleeve': palette.paper,
    '--disc-sleeve-fold': palette.fold,

    /*
     * A sleeve is 125mm square against an envelope's 220mm long edge, so it is
     * appreciably smaller — but it is measured against the box's WIDTH here
     * where the envelope is measured against its height, and being square it
     * ends up occupying a very different piece of the box: full across, short.
     */
    '--disc-width': t1(seed, 40, 0.74, 0.84),

    '--disc-tilt': `${t1(seed, 41, -2.6, 2.6)}deg`,
    '--disc-lift': `${t1(seed, 42, -3, 2)}%`,

    /*
     * THE WINDOW, and the disc behind it. Centred, because that is where the
     * hole in a sleeve is; sized to leave a decent margin of paper, because a
     * window that reaches the edges would leave the sleeve reading as a ring
     * rather than as a square with a hole in it.
     */
    '--disc-window': `${t1(seed, 43, 62, 70)}%`,
    /*
     * The disc is very slightly LARGER than the window it shows through, which
     * is what stops the two reading as one drawn circle: the paper's edge
     * crosses the disc rather than meeting it.
     *
     * Expressed as a percentage of the WINDOW rather than of the sleeve, so the
     * stylesheet can spend it directly. A percentage of the sleeve would have
     * had to be divided by the window's own percentage to be useful, and CSS
     * calc cannot divide by a percentage at all — the rule would have parsed as
     * invalid and the disc would simply not have drawn.
     */
    '--disc-face-size': `${t1(seed, 44, 104, 112)}%`,
    /* The clear centre and the spindle hole. Fixed proportions: a CD's are. */
    '--disc-centre': '32%',
    '--disc-hole': '15%',

    /*
     * WHERE THE LAMP LANDS ON IT.
     *
     * The one seeded trait on the disc that does real work. A disc's highlight
     * is a hard-edged arc whose angle depends on how the disc happens to be
     * sitting, so two discs in two boxes catch the light differently — and that
     * single difference is what stops a row of them looking like the same
     * clip-art circle stamped twice.
     */
    /*
     * Named "-angle" rather than "--disc-sheen", which is the COLOUR token in
     * tokens.css. A custom property and a design token that share a name is not
     * a clash the browser reports — the nearer declaration simply wins, and the
     * disc's highlight would have been painted in "37.4deg".
     */
    '--disc-sheen-angle': `${t1(seed, 45, -46, 46)}deg`,
    '--disc-sheen-w': `${t1(seed, 46, 16, 30)}%`,

    /*
     * THE THUMB NOTCH — the half-moon cut into the sleeve's edge so a disc can
     * be got out of it. It is small, and it is the detail that says "paper
     * sleeve" rather than "square envelope" at a size where nothing else does.
     */
    '--disc-notch': `${t1(seed, 47, 15, 20)}%`,
    '--disc-notch-x': `${t1(seed, 48, 42, 58)}%`,

    /* The written label, on the paper below the window. */
    '--disc-ink-top': `${t1(seed, 49, 79, 84)}%`,
    '--disc-ink-angle': `${t1(seed, 50, -2, 2)}deg`,
    '--disc-ink-alpha': t1(seed, 51, 0.72, 0.9),

    /*
     * The band across the sleeve's mouth. Near the top, because that is the
     * edge a disc comes out of — see the note on --tie-x in cassetteVars for
     * why a sleeve is banded rather than sealed.
     */
    '--tie-x': `${t1(seed, 52, 36, 64)}%`,
    '--tie-y': `${t1(seed, 53, 9, 15)}%`,
    '--tie-w': `${t1(seed, 54, 6, 9)}%`,
  };
}

/* ===========================================================================
 * THE IN-TRANSIT DOCKET (BRIEF §7).
 *
 * A postal docket: a small buff card, printed with ruled boxes that have not
 * been filled in, and franked with a smudged handstamp. No date and no name,
 * because there is nothing yet to write.
 *
 * ---------------------------------------------------------------------------
 * IT HAS TO LOOK LIKE PAPERWORK, NOT LIKE MAIL.
 *
 * This is the one object on the wall that must NOT be mistaken for something
 * she can open, and the way it says so is by being a different kind of thing
 * altogether. Mail here is soft: aged stock, ink, wax, twine, an object with
 * weight. A docket is administrative — thin card, straight ruled lines, a
 * rubber stamp, and a shape that is plainly a form rather than a container.
 * Nothing about it is sealed, so there is nothing about it to break.
 *
 * It also sits FURTHER BACK IN THE BOX than a real item does, up under the
 * overhang where the lamp does not reach. Envelope.module.css has carried an
 * unused `.sealed` rule for exactly this since the day the sealed state was
 * removed, and its note says so: an object standing at the back of an unlit box
 * is what "not yet" looks like when you are not allowed to write the words.
 */

export function docketVars(token: string): Record<string, string> {
  const seed = seedOf(token);

  return {
    /*
     * Buff card, and notably duller and greyer than any of the envelope papers.
     * It is a form, not stationery.
     */
    '--doc-card': 'var(--docket-card)',
    '--doc-rule': 'var(--docket-rule)',

    /*
     * SMALLER THAN EVERYTHING ELSE, and set back. Both say the same thing
     * without saying it: there is less here than there is in the other boxes.
     */
    '--doc-width': t1(seed, 60, 0.6, 0.68),
    '--doc-ratio': t1(seed, 61, 1.45, 1.62),

    /* Dropped in rather than filed. A card is light and lands askew. */
    '--doc-tilt': `${t1(seed, 62, -5, 5)}deg`,
    '--doc-lift': `${t1(seed, 63, -13, -7)}%`,

    /* The ruled boxes waiting to be filled in. Three or four of them. */
    '--doc-rule-top': `${t1(seed, 64, 40, 48)}%`,
    '--doc-rule-gap': `${t1(seed, 65, 13, 17)}%`,
    '--doc-rule-inset': `${t1(seed, 66, 12, 18)}%`,

    /*
     * THE HANDSTAMP. Struck at an angle, half off the edge of the card, the way
     * a busy counter clerk cancels a hundred of them an hour. It is the only
     * thing on the docket that is not a ruled line, and it is what makes the
     * card read as processed rather than blank.
     */
    '--doc-stamp-x': `${t1(seed, 67, 46, 68)}%`,
    '--doc-stamp-y': `${t1(seed, 68, 14, 26)}%`,
    '--doc-stamp-size': `${t1(seed, 69, 46, 58)}%`,
    '--doc-stamp-angle': `${t1(seed, 70, -28, 28)}deg`,
    '--doc-stamp-alpha': t1(seed, 71, 0.3, 0.46),
  };
}
